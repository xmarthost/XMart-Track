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

import io.netty.buffer.ByteBuf;
import io.netty.buffer.Unpooled;
import io.netty.handler.codec.TooLongFrameException;

import jakarta.inject.Inject;
import jakarta.inject.Singleton;
import java.io.IOException;
import java.io.OutputStream;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

@Singleton
public class VideoStreamManager {

    private static final int MAX_SEGMENTS = 5;
    private static final int MAX_SEGMENT_SIZE = 5 * 1024 * 1024;

    // a stream nobody has looked at for this long is closed, so the camera stops using mobile data
    private static final long IDLE_TIMEOUT = 60_000;

    private final Map<String, DeviceStream> streams = new ConcurrentHashMap<>();
    private final Map<String, Long> lastAccess = new ConcurrentHashMap<>();
    private final Map<Long, List<Map<String, Object>>> recordings = new ConcurrentHashMap<>();

    @Inject
    public VideoStreamManager() {}

    public void handleFrame(
            long deviceId, int channel, ByteBuf nalData, long timestamp, boolean isKeyFrame, int payloadType) {
        DeviceStream stream = streams.computeIfAbsent(deviceId + "_" + channel, k -> new DeviceStream());
        stream.addFrame(nalData, timestamp, isKeyFrame, payloadType);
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

    public void stopRecording(long deviceId, int channel) {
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

    static class DeviceStream {

        private record Segment(ByteBuf data, long duration) { }

        private final VideoStreamWriter writer = new VideoStreamWriter();
        private final LinkedHashMap<Integer, Segment> segments = new LinkedHashMap<>();
        private ByteBuf currentSegment;
        private int segmentIndex;
        private long firstTimestamp;
        private long segmentTimestamp;
        private boolean released;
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

        synchronized void addFrame(ByteBuf nalData, long timestamp, boolean isKeyFrame, int payloadType) {
            if (released || (currentSegment == null && !isKeyFrame)) {
                return;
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
            segments.put(segmentIndex++, new Segment(currentSegment, timestamp - segmentTimestamp));
            currentSegment = null;

            while (segments.size() > MAX_SEGMENTS) {
                Integer oldest = segments.keySet().iterator().next();
                segments.remove(oldest).data().release();
            }
        }

        synchronized void release() {
            released = true;
            closeRecorder();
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

            StringBuilder sb = new StringBuilder();
            sb.append("#EXTM3U\n");
            sb.append("#EXT-X-VERSION:3\n");
            sb.append("#EXT-X-TARGETDURATION:5\n");
            sb.append("#EXT-X-MEDIA-SEQUENCE:").append(firstIndex).append("\n");

            for (Map.Entry<Integer, Segment> entry : segments.entrySet()) {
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
