/*
 * Copyright 2026 Anton Tananaev (anton@traccar.org)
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
package org.traccar.media;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.netty.buffer.ByteBuf;
import io.netty.buffer.Unpooled;
import io.netty.handler.codec.TooLongFrameException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.traccar.config.Config;
import org.traccar.config.Keys;

import jakarta.inject.Inject;
import jakarta.inject.Singleton;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.Arrays;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;

@Singleton
public class VideoStreamManager {

    private static final Logger LOGGER = LoggerFactory.getLogger(VideoStreamManager.class);

    // a camera starts a new piece at every key frame (often every second): keep enough of them for
    // players that reload the list only every few seconds (Android)
    private static final int MAX_SEGMENTS = 12;
    private static final int MAX_SEGMENT_SIZE = 5 * 1024 * 1024;

    // a stream nobody has looked at for this long is closed, so the camera stops using mobile data
    private static final long IDLE_TIMEOUT = 60_000;

    private final Map<String, DeviceStream> streams = new ConcurrentHashMap<>();
    private final Map<String, Long> lastAccess = new ConcurrentHashMap<>();
    private final Map<Long, List<Map<String, Object>>> recordings = new ConcurrentHashMap<>();

    // cameras that are not plugged in: a dash cam reports how many cameras it can take (often 4), not how many
    // are connected. A channel that sends nothing for this long after being asked, while another camera of the same
    // vehicle sends video, is remembered as "no camera" (kept in media.path/camera-channels.json)
    static final long NO_VIDEO_AFTER = 30_000;

    private final Map<String, Long> lastFrame = new ConcurrentHashMap<>();
    private final Map<Long, Set<Integer>> missing = new ConcurrentHashMap<>();
    private final ScheduledExecutorService checker = Executors.newSingleThreadScheduledExecutor(r -> {
        Thread thread = new Thread(r, "camera check");
        thread.setDaemon(true);
        return thread;
    });
    private final ObjectMapper mapper = new ObjectMapper();
    // recordings that start with the first picture (playback saved to the recording storage)
    private final Map<String, Supplier<OutputStream>> recordOnStart = new ConcurrentHashMap<>();
    private final Path missingFile;

    @Inject
    public VideoStreamManager(Config config) {
        checker.scheduleWithFixedDelay(this::closeIdleRecorders, 1, 1, TimeUnit.MINUTES);
        String media = config != null ? config.getString(Keys.MEDIA_PATH) : null;
        missingFile = media != null ? Paths.get(media, "camera-channels.json") : null;
        if (missingFile != null && Files.exists(missingFile)) {
            try {
                Map<Long, Set<Integer>> saved = mapper.readValue(
                        missingFile.toFile(), new TypeReference<Map<Long, Set<Integer>>>() { });
                saved.forEach((device, channels) -> missing.put(device, new TreeSet<>(channels)));
            } catch (IOException e) {
                LOGGER.warn("Camera channels file not read", e);
            }
        }
    }

    public VideoStreamManager() {
        this(null);
    }

    private void saveMissing() {
        if (missingFile == null) {
            return;
        }
        try {
            Files.createDirectories(missingFile.getParent());
            mapper.writeValue(missingFile.toFile(), new HashMap<>(missing));
        } catch (IOException e) {
            LOGGER.warn("Camera channels file not saved", e);
        }
    }

    public Set<Integer> getMissingChannels(long deviceId) {
        return missing.getOrDefault(deviceId, Set.of());
    }

    public void clearMissingChannels(long deviceId) {
        if (missing.remove(deviceId) != null) {
            saveMissing();
        }
    }

    // after asking a camera for video: did it come?
    public void checkChannel(long deviceId, int channel) {
        long asked = System.currentTimeMillis();
        checker.schedule(() -> {
            Long last = lastFrame.get(deviceId + "_" + channel);
            if (last != null && last >= asked) {
                return; // video came (handleFrame already cleared the mark)
            }
            boolean otherWorks = lastFrame.entrySet().stream().anyMatch(e -> e.getKey().startsWith(deviceId + "_")
                    && !e.getKey().equals(deviceId + "_" + channel) && e.getValue() >= asked);
            if (otherWorks && missing.computeIfAbsent(deviceId, k -> new TreeSet<>()).add(channel)) {
                LOGGER.info("Video device {} CH{}: no picture while other cameras work, hidden", deviceId, channel);
                saveMissing();
            }
        }, NO_VIDEO_AFTER, TimeUnit.MILLISECONDS);
    }

    public void handleFrame(
            long deviceId, int channel, ByteBuf nalData, long timestamp, boolean isKeyFrame, int payloadType) {
        lastFrame.put(deviceId + "_" + channel, System.currentTimeMillis());
        Set<Integer> gone = missing.get(deviceId);
        if (gone != null && gone.remove(channel)) {
            saveMissing();
        }
        DeviceStream stream = streams.computeIfAbsent(
                deviceId + "_" + channel, k -> new DeviceStream("device " + deviceId + " CH" + channel));
        var recorder = recordOnStart.remove(deviceId + "_" + channel);
        if (recorder != null) {
            OutputStream output = recorder.get();
            if (output != null) {
                stream.setRecorder(output);
            }
        }
        stream.addFrame(nalData, timestamp, isKeyFrame, payloadType);
    }

    // sound of the camera (JT/T 1078 data type 3); played together with the video of the same channel
    public void handleAudio(long deviceId, int channel, ByteBuf data, long timestamp, int payloadType) {
        DeviceStream stream = streams.get(deviceId + "_" + channel);
        if (stream != null) {
            byte[] bytes = new byte[data.readableBytes()];
            data.getBytes(data.readerIndex(), bytes);
            stream.addAudio(bytes, timestamp, payloadType);
        }
    }

    // called when an app or browser asks for the stream, or when the video is requested
    public void touch(long deviceId, int channel) {
        lastAccess.put(deviceId + "_" + channel, System.currentTimeMillis());
    }

    public void release(long deviceId, int channel) {
        lastAccess.remove(deviceId + "_" + channel);
    }

    public boolean isWatched(long deviceId, int channel) {
        Long time = lastAccess.get(deviceId + "_" + channel);
        return time != null && System.currentTimeMillis() - time < IDLE_TIMEOUT;
    }

    // recorded files on the camera's memory card (answer to the file list request)
    public void setRecordings(long deviceId, List<Map<String, Object>> files) {
        recordings.put(deviceId, files);
    }

    public List<Map<String, Object>> getRecordings(long deviceId) {
        return recordings.get(deviceId);
    }

    public void clearRecordings(long deviceId) {
        recordings.remove(deviceId);
    }

    // saves the video to a file (MPEG-TS) until stopRecording; returns false when nothing is streaming
    public boolean startRecording(long deviceId, int channel, OutputStream output) {
        DeviceStream stream = streams.get(deviceId + "_" + channel);
        if (stream == null) {
            return false;
        }
        stream.setRecorder(output);
        return true;
    }

    /** record from the first picture of the next stream of this channel (the stream does not exist yet) */
    public void recordOnStart(long deviceId, int channel, Supplier<OutputStream> output) {
        recordOnStart.put(deviceId + "_" + channel, output);
    }

    // a recording ends when nobody watches any more (app closed without stop)
    private void closeIdleRecorders() {
        streams.forEach((key, stream) -> {
            Long time = lastAccess.get(key);
            if (time == null || System.currentTimeMillis() - time > IDLE_TIMEOUT) {
                stream.setRecorder(null);
            }
        });
    }

    public void stopRecording(long deviceId, int channel) {
        recordOnStart.remove(deviceId + "_" + channel);
        DeviceStream stream = streams.get(deviceId + "_" + channel);
        if (stream != null) {
            stream.setRecorder(null);
        }
    }

    public String getPlaylist(long deviceId, int channel) {
        DeviceStream stream = streams.get(deviceId + "_" + channel);
        return stream != null ? stream.getPlaylist() : DeviceStream.EMPTY_PLAYLIST;
    }

    public void removeStream(long deviceId, int channel) {
        DeviceStream stream = streams.remove(deviceId + "_" + channel);
        if (stream != null) {
            stream.release();
        }
    }

    public ByteBuf getSegment(long deviceId, int channel, int index) {
        DeviceStream stream = streams.get(deviceId + "_" + channel);
        return stream != null ? stream.getSegment(index) : null;
    }

    // true when the frame holds a picture the player can start from (H.264 IDR or SPS,
    // H.265 IRAP or VPS/SPS); some cameras mark every frame as a P frame
    static boolean isKeyFrame(ByteBuf data, boolean isH265) {
        int end = data.writerIndex() - 3;
        for (int i = data.readerIndex(); i < end; i++) {
            if (data.getByte(i) == 0 && data.getByte(i + 1) == 0 && data.getByte(i + 2) == 1) {
                int header = data.getUnsignedByte(i + 3);
                if (isH265) {
                    int type = (header >> 1) & 0x3F;
                    if ((type >= 16 && type <= 21) || type == 32 || type == 33) {
                        return true;
                    }
                } else {
                    int type = header & 0x1F;
                    if (type == 5 || type == 7) {
                        return true;
                    }
                }
                i += 2;
            }
        }
        return false;
    }

    static class DeviceStream {

        private record Segment(ByteBuf data, long duration, boolean discontinuity) { }

        private final String name;
        private ByteBuf pending;
        private long pendingTimestamp;
        private boolean pendingKeyFrame;
        private int pendingPayloadType;
        private int framesWithoutKey;
        private volatile boolean started;
        private int targetDuration = 1;

        // sound: transcoder, time of its first sample (camera clock, ms) and samples sent / received
        private AudioTranscoder audio;
        private boolean audioFailed;
        private volatile boolean withAudio;
        private boolean nextDiscontinuity;
        private int discontinuitySequence;
        private long audioStart = -1;
        private long audioInputBytes;
        private long audioOutputFrames;

        DeviceStream(String name) {
            this.name = name;
        }

        private final VideoStreamWriter writer = new VideoStreamWriter();
        private final LinkedHashMap<Integer, Segment> segments = new LinkedHashMap<>();
        private ByteBuf currentSegment;
        private int segmentIndex;
        private volatile long firstTimestamp;
        private volatile long segmentTimestamp;
        private volatile boolean released;
        private OutputStream recorder;

        synchronized void setRecorder(OutputStream output) {
            closeRecorder();
            recorder = output;
        }

        private void closeRecorder() {
            if (recorder != null) {
                try {
                    recorder.close();
                } catch (IOException ignored) {
                    // file already closed
                }
                recorder = null;
            }
        }

        // parts with the same time (SPS, PPS and the picture sent one by one) make one picture
        synchronized void addFrame(ByteBuf nalData, long timestamp, boolean isKeyFrame, int payloadType) {
            if (released) {
                return;
            }
            boolean key = isKeyFrame || isKeyFrame(nalData, payloadType == 99);
            if (pending != null && timestamp == pendingTimestamp && payloadType == pendingPayloadType) {
                if (pending.readableBytes() + nalData.readableBytes() > MAX_SEGMENT_SIZE) {
                    release();
                    throw new TooLongFrameException();
                }
                pending.writeBytes(nalData, nalData.readerIndex(), nalData.readableBytes());
                pendingKeyFrame |= key;
                return;
            }
            flushPending();
            if (pending == null) {
                LOGGER.info("Video {}: receiving ({})", name, payloadType == 99 ? "H.265" : "H.264");
                pending = Unpooled.buffer(nalData.readableBytes());
            }
            pending.writeBytes(nalData, nalData.readerIndex(), nalData.readableBytes());
            pendingTimestamp = timestamp;
            pendingKeyFrame = key;
            pendingPayloadType = payloadType;
        }

        // not synchronized: writing to ffmpeg must not hold the stream while ffmpeg hands back sound
        void addAudio(byte[] data, long timestamp, int payloadType) {
            AudioTranscoder transcoder;
            synchronized (this) {
                if (released || audioFailed || !started) {
                    return; // sound before the first picture has no time to go with
                }
                if (audio != null && audio.getPayloadType() != payloadType) {
                    audio.close();
                    audio = null;
                }
                if (audio == null || audio.isClosed()) {
                    audio = new AudioTranscoder(name, payloadType, this::addAudioFrame);
                    if (!audio.start()) {
                        audio = null;
                        audioFailed = true;
                        return;
                    }
                    audioStart = -1;
                    audioInputBytes = 0;
                    audioOutputFrames = 0;
                }
                transcoder = audio;
            }
            byte[] bytes = AudioTranscoder.stripHisiHeader(data);
            if (payloadType == 26) {
                bytes = AudioTranscoder.decodeAdpcm(bytes);
            }
            int rate = AudioTranscoder.bytesPerSecond(payloadType);
            synchronized (this) {
                if (audioStart < 0) {
                    audioStart = timestamp;
                } else if (rate > 0) {
                    // a gap in the sound (lost pieces): fill it with silence so sound and picture stay together
                    long expected = audioStart + audioInputBytes * 1000 / rate;
                    long gap = timestamp - expected;
                    if (gap > 200 && gap < 3000) {
                        int fill = (int) (gap * rate / 1000) & ~1;
                        byte silence = payloadType == 6 ? (byte) 0xD5 : payloadType == 7 ? (byte) 0xFF : 0;
                        byte[] quiet = new byte[fill];
                        Arrays.fill(quiet, silence);
                        audioInputBytes += fill;
                        transcoder.write(quiet);
                    } else if (gap >= 3000) {
                        audioStart = timestamp - audioInputBytes * 1000 / rate;
                    }
                }
                audioInputBytes += bytes.length;
            }
            transcoder.write(bytes);
        }

        // an AAC frame from ffmpeg
        synchronized void addAudioFrame(byte[] adts) {
            if (released || audioStart < 0) {
                return;
            }
            long pts = audioStart - firstTimestamp
                    + audioOutputFrames * AudioTranscoder.SAMPLES_PER_FRAME * 1000 / AudioTranscoder.OUTPUT_RATE;
            audioOutputFrames += 1;
            if (!withAudio) {
                // the pieces made so far say "no sound": start again with sound at the next key frame
                withAudio = true;
                writer.setWithAudio(true);
                for (Segment segment : segments.values()) {
                    segment.data().release();
                }
                segments.clear();
                if (currentSegment != null) {
                    currentSegment.release();
                    currentSegment = null;
                }
                nextDiscontinuity = segmentIndex > 0;
                return;
            }
            if (currentSegment == null) {
                return;
            }
            try {
                writer.writeAudio(currentSegment, adts, pts);
            } catch (IndexOutOfBoundsException e) {
                release();
            }
        }

        private void flushPending() {
            if (pending == null || pending.readableBytes() == 0) {
                return;
            }
            try {
                writeFrame(pending, pendingTimestamp, pendingKeyFrame, pendingPayloadType);
            } finally {
                pending.clear();
            }
        }

        private void writeFrame(ByteBuf nalData, long timestamp, boolean isKeyFrame, int payloadType) {
            if (currentSegment == null && !isKeyFrame) {
                framesWithoutKey += 1;
                if (framesWithoutKey == 250) {
                    LOGGER.warn("Video {}: no key frame in 250 frames, the player cannot start", name);
                }
                return;
            }
            if (!started) {
                started = true;
                LOGGER.info("Video {}: first key frame, video starts", name);
            }
            if (isKeyFrame && currentSegment != null && timestamp > segmentTimestamp) {
                finalizeSegment(timestamp);
            }

            if (currentSegment == null) {
                currentSegment = Unpooled.buffer(1024, MAX_SEGMENT_SIZE);
                segmentTimestamp = timestamp;
                if (segmentIndex == 0) {
                    firstTimestamp = timestamp;
                }
            }

            try {
                writer.write(currentSegment, nalData, timestamp - firstTimestamp, isKeyFrame, payloadType);
            } catch (IndexOutOfBoundsException e) {
                release();
                throw new TooLongFrameException(e);
            }
        }

        private void finalizeSegment(long timestamp) {
            if (recorder != null) {
                try {
                    currentSegment.getBytes(currentSegment.readerIndex(), recorder, currentSegment.readableBytes());
                } catch (IOException e) {
                    closeRecorder();
                }
            }
            segments.put(segmentIndex++, new Segment(currentSegment, timestamp - segmentTimestamp, nextDiscontinuity));
            nextDiscontinuity = false;
            currentSegment = null;

            while (segments.size() > MAX_SEGMENTS) {
                Integer oldest = segments.keySet().iterator().next();
                Segment removed = segments.remove(oldest);
                if (removed.discontinuity()) {
                    discontinuitySequence += 1;
                }
                removed.data().release();
            }
        }

        synchronized void release() {
            released = true;
            closeRecorder();
            if (audio != null) {
                audio.close();
                audio = null;
            }
            if (pending != null) {
                pending.release();
                pending = null;
            }
            if (currentSegment != null) {
                currentSegment.release();
                currentSegment = null;
            }
            for (Segment segment : segments.values()) {
                segment.data().release();
            }
            segments.clear();
        }

        static final String EMPTY_PLAYLIST =
                "#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-TARGETDURATION:5\n#EXT-X-MEDIA-SEQUENCE:0\n";

        synchronized String getPlaylist() {
            if (segments.isEmpty()) {
                return EMPTY_PLAYLIST;
            }

            int firstIndex = segments.keySet().iterator().next();

            // the target duration tells the player how often to reload the list: it must match the
            // pieces, or a phone player asks too late and finds its next piece already gone
            long longest = segments.values().stream().mapToLong(Segment::duration).max().orElse(1000);
            targetDuration = Math.max(targetDuration, (int) Math.max(1, Math.ceil(longest / 1000.0)));

            StringBuilder sb = new StringBuilder();
            sb.append("#EXTM3U\n");
            sb.append("#EXT-X-VERSION:3\n");
            sb.append("#EXT-X-TARGETDURATION:").append(targetDuration).append("\n");
            sb.append("#EXT-X-MEDIA-SEQUENCE:").append(firstIndex).append("\n");
            if (discontinuitySequence > 0) {
                sb.append("#EXT-X-DISCONTINUITY-SEQUENCE:").append(discontinuitySequence).append("\n");
            }

            for (Map.Entry<Integer, Segment> entry : segments.entrySet()) {
                if (entry.getValue().discontinuity()) {
                    sb.append("#EXT-X-DISCONTINUITY\n");
                }
                sb.append("#EXTINF:").append(entry.getValue().duration() / 1000.0).append(",\n");
                sb.append(entry.getKey()).append(".ts\n");
            }

            return sb.toString();
        }

        synchronized ByteBuf getSegment(int index) {
            Segment segment = segments.get(index);
            return segment != null ? segment.data().retainedDuplicate() : null;
        }
    }

}
