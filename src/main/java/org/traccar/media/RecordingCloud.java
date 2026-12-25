/*
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
package org.traccar.media;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.traccar.config.Config;
import org.traccar.config.Keys;

import jakarta.inject.Inject;
import jakarta.inject.Singleton;
import java.io.FilterOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.attribute.PosixFilePermissions;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.Date;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

/**
 * Saved camera recordings on the owner's own storage (Storage Box / cPanel, see {@link RemoteStorage}), so the
 * tracking server's small disk keeps nothing. A finished recording (TS) is turned into an MP4 that starts
 * playing at once (index at the front), uploaded, listed in an index on this server and removed here.
 * Old ones are deleted after the retention days. Settings and the index are files in the media folder;
 * the password never leaves the server.
 */
@Singleton
public class RecordingCloud {

    private static final Logger LOGGER = LoggerFactory.getLogger(RecordingCloud.class);

    public record Clip(String uniqueId, String name, long size, long time, String remote) {
    }

    private final Path settingsFile;
    private final Path indexFile;
    private final ObjectMapper mapper = new ObjectMapper();
    private final ExecutorService uploader = Executors.newSingleThreadExecutor(r -> {
        Thread thread = new Thread(r, "recording-upload");
        thread.setDaemon(true);
        return thread;
    });
    private final ScheduledExecutorService cleaner = Executors.newSingleThreadScheduledExecutor(r -> {
        Thread thread = new Thread(r, "recording-retention");
        thread.setDaemon(true);
        return thread;
    });

    private RemoteStorage.Settings settings;
    private RemoteStorage target;
    private final List<Clip> clips = new ArrayList<>();

    @Inject
    public RecordingCloud(Config config) {
        String media = config.getString(Keys.MEDIA_PATH);
        Path base = media != null ? Paths.get(media).toAbsolutePath().normalize() : null;
        settingsFile = base != null ? base.resolve("recording-storage.json") : null;
        indexFile = base != null ? base.resolve("recording-index.json") : null;
        try {
            if (settingsFile != null && Files.exists(settingsFile)) {
                settings = mapper.readValue(settingsFile.toFile(), RemoteStorage.Settings.class);
            }
            if (indexFile != null && Files.exists(indexFile)) {
                clips.addAll(mapper.readValue(indexFile.toFile(), new TypeReference<List<Clip>>() { }));
            }
        } catch (IOException e) {
            LOGGER.warn("Recording storage settings could not be read", e);
        }
        if (settings == null) {
            settings = new RemoteStorage.Settings("off", "", 0, "", "", "xmart-recordings", 30, true);
        }
        target = settings.enabled() ? RemoteStorage.create(settings) : null;
        cleaner.scheduleWithFixedDelay(this::removeOld, 10, 360, TimeUnit.MINUTES);
    }

    public synchronized RemoteStorage.Settings getSettings() {
        return settings;
    }

    public synchronized boolean enabled() {
        return target != null;
    }

    public synchronized boolean autoSave() {
        return target != null && settings.autoSave();
    }

    /** an empty password keeps the saved one */
    public synchronized void setSettings(RemoteStorage.Settings value) throws IOException {
        String password = value.password() == null || value.password().isEmpty()
                ? settings.password() : value.password();
        settings = new RemoteStorage.Settings(
                value.type(), value.host() != null ? value.host().trim() : "", value.port(),
                value.username() != null ? value.username().trim() : "", password, value.folder(),
                value.retentionDays(), value.autoSave());
        target = settings.enabled() ? RemoteStorage.create(settings) : null;
        if (settingsFile != null) {
            Files.createDirectories(settingsFile.getParent());
            mapper.writeValue(settingsFile.toFile(), settings);
            try {
                Files.setPosixFilePermissions(settingsFile, PosixFilePermissions.fromString(
                        "rw-------"));
            } catch (UnsupportedOperationException | IOException ignored) {
                // not a POSIX file system
            }
        }
    }

    /** login, make the folder, write and delete a small file */
    public void test(RemoteStorage.Settings value) throws IOException {
        String password = value.password() == null || value.password().isEmpty()
                ? getSettings().password() : value.password();
        RemoteStorage.Settings trial = new RemoteStorage.Settings(
                value.type(), value.host(), value.port(), value.username(), password, value.folder(),
                value.retentionDays(), value.autoSave());
        if (!trial.enabled()) {
            throw new IOException("Choose SFTP or FTP and enter the host");
        }
        RemoteStorage.create(trial).test();
    }

    private synchronized void saveIndex() {
        if (indexFile == null) {
            return;
        }
        try {
            Files.createDirectories(indexFile.getParent());
            mapper.writeValue(indexFile.toFile(), clips);
        } catch (IOException e) {
            LOGGER.warn("Recording index could not be saved", e);
        }
    }

    public synchronized List<Clip> list(String uniqueId) {
        return clips.stream().filter(c -> c.uniqueId().equals(uniqueId))
                .sorted(Comparator.comparingLong(Clip::time).reversed()).toList();
    }

    public synchronized Clip find(String uniqueId, String name) {
        return clips.stream().filter(c -> c.uniqueId().equals(uniqueId) && c.name().equals(name))
                .findFirst().orElse(null);
    }

    public RemoteStorage.Download open(Clip clip, long offset) throws IOException {
        RemoteStorage current;
        synchronized (this) {
            current = target;
        }
        if (current == null) {
            throw new IOException("Recording storage is switched off");
        }
        return current.open(clip.remote(), offset);
    }

    public void delete(Clip clip) throws IOException {
        RemoteStorage current;
        synchronized (this) {
            current = target;
        }
        if (current != null) {
            current.delete(clip.remote());
        }
        synchronized (this) {
            clips.remove(clip);
        }
        saveIndex();
    }

    /**
     * The recording file is written through this stream; when it is closed (recording stopped or the video
     * ended), the file goes to the storage.
     */
    public OutputStream wrap(OutputStream output, Path file, String uniqueId) {
        return new FilterOutputStream(output) {
            private boolean closed;

            @Override
            public void write(byte[] b, int off, int len) throws IOException {
                out.write(b, off, len);
            }

            @Override
            public void close() throws IOException {
                if (closed) {
                    return;
                }
                closed = true;
                super.close();
                uploader.execute(() -> store(file, uniqueId));
            }
        };
    }

    // TS → MP4 with the index at the front, so the player can start before the whole file is read
    static Path toMp4(Path ts) {
        Path mp4 = ts.resolveSibling(ts.getFileName().toString().replaceAll("\\.ts$", "") + ".mp4");
        try {
            Process process = new ProcessBuilder(
                    "ffmpeg", "-nostdin", "-loglevel", "error", "-y", "-i", ts.toString(),
                    "-c", "copy", "-bsf:a", "aac_adtstoasc", "-movflags", "+faststart", mp4.toString())
                    .redirectErrorStream(true).redirectOutput(ProcessBuilder.Redirect.DISCARD).start();
            if (process.waitFor(10, TimeUnit.MINUTES) && process.exitValue() == 0 && Files.size(mp4) > 0) {
                return mp4;
            }
            process.destroyForcibly();
        } catch (IOException e) {
            LOGGER.warn("ffmpeg not available, saving the recording as TS");
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
        try {
            Files.deleteIfExists(mp4);
        } catch (IOException ignored) {
            // nothing to delete
        }
        return ts;
    }

    private void store(Path file, String uniqueId) {
        RemoteStorage current;
        String base;
        synchronized (this) {
            current = target;
            base = settings.base();
        }
        try {
            if (current == null || !Files.exists(file) || Files.size(file) < 1024) {
                return; // storage off: the file stays on the server; empty recordings are not kept
            }
            Path upload = toMp4(file);
            String name = upload.getFileName().toString();
            String day = new SimpleDateFormat("yyyy-MM-dd").format(new Date());
            String remote = base + "/" + uniqueId + "/" + day + "/" + name;
            long size = Files.size(upload);
            current.upload(upload, remote);
            synchronized (this) {
                clips.removeIf(c -> c.uniqueId().equals(uniqueId) && c.name().equals(name));
                clips.add(new Clip(uniqueId, name, size, System.currentTimeMillis(), remote));
            }
            saveIndex();
            Files.deleteIfExists(file);
            Files.deleteIfExists(upload);
            LOGGER.info("Recording {} of {} saved to storage ({} KB)", name, uniqueId, size / 1024);
        } catch (IOException e) {
            LOGGER.warn("Recording {} could not be saved to storage, kept on the server", file, e);
        }
    }

    private void removeOld() {
        int days;
        List<Clip> old;
        synchronized (this) {
            days = settings.retentionDays();
            if (days <= 0 || target == null) {
                return;
            }
            long limit = System.currentTimeMillis() - TimeUnit.DAYS.toMillis(days);
            old = clips.stream().filter(c -> c.time() < limit).toList();
        }
        for (Clip clip : old) {
            try {
                delete(clip);
            } catch (IOException e) {
                LOGGER.warn("Old recording {} could not be deleted", clip.remote(), e);
            }
        }
    }

}
