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

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;

/**
 * XMart: sound of a JT/T 1078 camera (G.711A/U, G.726, IMA ADPCM, AAC, MP3) turned into AAC (ADTS) frames that
 * phones and browsers play in HLS. One ffmpeg process per camera channel while somebody watches it.
 * Without ffmpeg on the server the video keeps working without sound.
 */
public class AudioTranscoder {

    private static final Logger LOGGER = LoggerFactory.getLogger(AudioTranscoder.class);

    public static final int OUTPUT_RATE = 16000;
    public static final int SAMPLES_PER_FRAME = 1024;

    private static volatile Boolean ffmpegAvailable;

    static boolean ffmpegAvailable() {
        if (ffmpegAvailable == null) {
            try {
                Process process = new ProcessBuilder("ffmpeg", "-hide_banner", "-version")
                        .redirectErrorStream(true).start();
                process.getInputStream().readAllBytes();
                ffmpegAvailable = process.waitFor() == 0;
            } catch (IOException e) {
                ffmpegAvailable = false;
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                ffmpegAvailable = false;
            }
            if (!ffmpegAvailable) {
                LOGGER.warn("Video sound needs ffmpeg on the server (apt-get install ffmpeg); video stays silent");
            }
        }
        return ffmpegAvailable;
    }

    // JT/T 1078 table 12: audio payload types
    static List<String> inputFormat(int payloadType) {
        return switch (payloadType) {
            case 6 -> List.of("-f", "alaw", "-ar", "8000", "-ac", "1");
            case 7 -> List.of("-f", "mulaw", "-ar", "8000", "-ac", "1");
            case 8 -> List.of("-f", "g726le", "-code_size", "4", "-sample_rate", "8000");
            case 16 -> List.of("-f", "s16be", "-ar", "8000", "-ac", "1");
            case 22, 23, 26 -> List.of("-f", "s16le", "-ar", "8000", "-ac", "1"); // 26: decoded here
            case 17, 25 -> List.of("-f", "mp3");
            case 19, 21, 24, 27 -> List.of("-f", "aac");
            default -> null;
        };
    }

    static String codecName(int payloadType) {
        return switch (payloadType) {
            case 6 -> "G.711A";
            case 7 -> "G.711U";
            case 8 -> "G.726";
            case 16, 22, 23 -> "PCM";
            case 26 -> "ADPCM";
            case 17, 25 -> "MP3";
            case 19, 21, 24, 27 -> "AAC";
            default -> "type " + payloadType;
        };
    }

    // bytes of one second of input, for the time of each piece (0 = not known)
    static int bytesPerSecond(int payloadType) {
        return switch (payloadType) {
            case 6, 7 -> 8000;
            case 8 -> 4000;
            case 16, 22, 23, 26 -> 16000;
            default -> 0;
        };
    }

    // HiSilicon chips put a 4-byte header (00 01 length/2 00) before each sound frame
    static byte[] stripHisiHeader(byte[] data) {
        if (data.length > 4 && data[0] == 0 && data[1] == 1 && data[3] == 0) {
            int words = data[2] & 0xFF;
            int rest = data.length - 4;
            if (Math.abs(words * 2 - rest) <= 4 || words * 2 == rest + 4) {
                byte[] out = new byte[rest];
                System.arraycopy(data, 4, out, 0, rest);
                return out;
            }
        }
        return data;
    }

    private static final int[] INDEX_TABLE = {-1, -1, -1, -1, 2, 4, 6, 8, -1, -1, -1, -1, 2, 4, 6, 8};
    private static final int[] STEP_TABLE = {
        7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97,
        107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796,
        876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428,
        4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350,
        22385, 24623, 27086, 29794, 32767,
    };

    // HiSilicon IMA ADPCM: 4-byte state (sample, step index) then 4-bit codes, low nibble first; gives 16-bit PCM
    static byte[] decodeAdpcm(byte[] data) {
        if (data.length < 4) {
            return new byte[0];
        }
        int predictor = (short) ((data[0] & 0xFF) | (data[1] << 8));
        int index = Math.min(88, Math.max(0, data[2] & 0xFF));
        byte[] out = new byte[(data.length - 4) * 4 + 2];
        int o = 0;
        out[o++] = (byte) predictor;
        out[o++] = (byte) (predictor >> 8);
        for (int i = 4; i < data.length; i++) {
            for (int shift = 0; shift <= 4; shift += 4) {
                int code = (data[i] >> shift) & 0x0F;
                int step = STEP_TABLE[index];
                int diff = step >> 3;
                if ((code & 4) != 0) {
                    diff += step;
                }
                if ((code & 2) != 0) {
                    diff += step >> 1;
                }
                if ((code & 1) != 0) {
                    diff += step >> 2;
                }
                predictor += (code & 8) != 0 ? -diff : diff;
                predictor = Math.max(-32768, Math.min(32767, predictor));
                index = Math.max(0, Math.min(88, index + INDEX_TABLE[code]));
                out[o++] = (byte) predictor;
                out[o++] = (byte) (predictor >> 8);
            }
        }
        return out;
    }

    private final String name;
    private final int payloadType;
    private final Consumer<byte[]> output;
    private Process process;
    private OutputStream input;
    private volatile boolean closed;

    AudioTranscoder(String name, int payloadType, Consumer<byte[]> output) {
        this.name = name;
        this.payloadType = payloadType;
        this.output = output;
    }

    int getPayloadType() {
        return payloadType;
    }

    // false when this sound cannot be played (no ffmpeg, unknown codec, ffmpeg stopped)
    synchronized boolean start() {
        List<String> format = inputFormat(payloadType);
        if (format == null || !ffmpegAvailable()) {
            return false;
        }
        List<String> command = new ArrayList<>(List.of("ffmpeg", "-hide_banner", "-loglevel", "error",
                "-fflags", "nobuffer", "-probesize", "32"));
        command.addAll(format);
        command.addAll(List.of("-i", "pipe:0", "-vn", "-c:a", "aac", "-b:a", "32k", "-ar", String.valueOf(OUTPUT_RATE),
                "-ac", "1", "-f", "adts", "-flush_packets", "1", "pipe:1"));
        try {
            process = new ProcessBuilder(command).redirectError(ProcessBuilder.Redirect.DISCARD).start();
        } catch (IOException e) {
            LOGGER.warn("Video {}: sound not started: {}", name, e.getMessage());
            return false;
        }
        input = process.getOutputStream();
        Thread reader = new Thread(() -> readFrames(process.getInputStream()), "audio " + name);
        reader.setDaemon(true);
        reader.start();
        LOGGER.info("Video {}: sound {} -> AAC", name, codecName(payloadType));
        return true;
    }

    private void readFrames(InputStream stream) {
        byte[] header = new byte[7];
        try {
            while (!closed) {
                if (stream.readNBytes(header, 0, 1) < 1) {
                    break;
                }
                if ((header[0] & 0xFF) != 0xFF) {
                    continue;
                }
                if (stream.readNBytes(header, 1, 6) < 6) {
                    break;
                }
                if ((header[1] & 0xF0) != 0xF0) {
                    continue;
                }
                int length = ((header[3] & 0x03) << 11) | ((header[4] & 0xFF) << 3) | ((header[5] & 0xE0) >> 5);
                if (length < 7) {
                    continue;
                }
                byte[] frame = new byte[length];
                System.arraycopy(header, 0, frame, 0, 7);
                if (stream.readNBytes(frame, 7, length - 7) < length - 7) {
                    break;
                }
                output.accept(frame);
            }
        } catch (IOException | RuntimeException e) {
            if (!closed) {
                LOGGER.info("Video {}: sound stopped: {}", name, e.getMessage());
            }
        }
    }

    synchronized void write(byte[] data) {
        if (closed || input == null) {
            return;
        }
        try {
            input.write(data);
            input.flush();
        } catch (IOException e) {
            close();
        }
    }

    boolean isClosed() {
        return closed;
    }

    synchronized void close() {
        closed = true;
        if (process != null) {
            process.destroy();
            process = null;
        }
    }

}
