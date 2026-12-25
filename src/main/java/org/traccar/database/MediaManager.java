/*
 * Copyright 2017 - 2022 Anton Tananaev (anton@traccar.org)
 *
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
package org.traccar.database;

import io.netty.buffer.ByteBuf;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.traccar.config.Config;
import org.traccar.config.Keys;

import jakarta.inject.Inject;
import jakarta.inject.Singleton;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.ByteBuffer;
import java.nio.channels.FileChannel;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Comparator;
import java.util.HexFormat;
import java.util.List;

@Singleton
public class MediaManager {

    private static final Logger LOGGER = LoggerFactory.getLogger(MediaManager.class);

    /** AI alarm photos: a long random part makes the link work without login, so a phone can show it */
    public static final String SHARED_MARK = "-ai-";

    private static final DateTimeFormatter DATE_FORMAT = DateTimeFormatter
            .ofPattern("yyyyMMddHHmmss").withZone(ZoneId.systemDefault());

    private static final SecureRandom RANDOM = new SecureRandom();

    private final Path path;

    @Inject
    public MediaManager(Config config) {
        String configuredPath = config.getString(Keys.MEDIA_PATH);
        path = configuredPath != null ? Paths.get(configuredPath).toAbsolutePath().normalize() : null;
    }

    private File createFile(String uniqueId, String name) throws IOException {
        Path filePath = path.resolve(uniqueId).resolve(name).normalize();
        if (!filePath.startsWith(path)) {
            throw new IOException("Invalid media path");
        }
        Path directoryPath = filePath.getParent();
        if (directoryPath != null) {
            Files.createDirectories(directoryPath);
        }
        return filePath.toFile();
    }

    /** where a file of this tracker is (or will be) saved */
    public Path getFilePath(String uniqueId, String fileName) throws IOException {
        if (path == null) {
            throw new IOException("Media path not set");
        }
        return createFile(uniqueId, fileName).toPath();
    }

    // photos and video clips saved for one tracker, newest first
    public List<String> listFiles(String uniqueId) {
        if (path == null) {
            return List.of();
        }
        Path directory = path.resolve(uniqueId).normalize();
        if (!directory.startsWith(path) || !Files.isDirectory(directory)) {
            return List.of();
        }
        try (var files = Files.list(directory)) {
            return files.map(file -> file.getFileName().toString())
                    .filter(name -> name.endsWith(".jpg") || name.endsWith(".ts") || name.endsWith(".mp4"))
                    .sorted(Comparator.comparing((String name) -> name.replaceAll("\\D", "")).reversed())
                    .limit(200)
                    .toList();
        } catch (IOException e) {
            return List.of();
        }
    }

    public OutputStream createFileStream(String uniqueId, String name, String extension) throws IOException {
        return new FileOutputStream(createFile(uniqueId, name + "." + extension));
    }

    public static boolean isShared(String name) {
        return name != null && name.matches("\\d{14}" + SHARED_MARK + "[0-9a-f]{32}\\.jpg");
    }

    public String writeSharedFile(String uniqueId, ByteBuf buf, String extension) {
        byte[] random = new byte[16];
        RANDOM.nextBytes(random);
        return writeNamedFile(uniqueId, buf, DATE_FORMAT.format(Instant.now()) + SHARED_MARK
                + HexFormat.of().formatHex(random) + "." + extension);
    }

    public String writeFile(String uniqueId, ByteBuf buf, String extension) {
        return writeNamedFile(uniqueId, buf, DATE_FORMAT.format(Instant.now()) + "." + extension);
    }

    private String writeNamedFile(String uniqueId, ByteBuf buf, String name) {
        if (path != null) {
            int size = buf.readableBytes();
            try (FileOutputStream output = new FileOutputStream(createFile(uniqueId, name));
                    FileChannel fileChannel = output.getChannel()) {
                ByteBuffer byteBuffer = buf.nioBuffer();
                int written = 0;
                while (written < size) {
                    written += fileChannel.write(byteBuffer);
                }
                fileChannel.force(false);
                return name;
            } catch (IOException e) {
                LOGGER.warn("Save media file error", e);
            }
        }
        return null;
    }

}
