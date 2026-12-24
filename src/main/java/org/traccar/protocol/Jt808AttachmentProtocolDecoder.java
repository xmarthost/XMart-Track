/*
 * Copyright 2026 XMart Track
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
package org.traccar.protocol;

import io.netty.buffer.ByteBuf;
import io.netty.buffer.ByteBufUtil;
import io.netty.buffer.Unpooled;
import io.netty.channel.Channel;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.traccar.BaseMediaProtocolDecoder;
import org.traccar.NetworkMessage;
import org.traccar.Protocol;
import org.traccar.database.MediaManager;
import org.traccar.helper.BitUtil;
import org.traccar.helper.Checksum;
import org.traccar.media.CameraAlarms;
import org.traccar.model.Position;
import org.traccar.session.DeviceSession;

import jakarta.inject.Inject;
import java.net.SocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

/**
 * Receives the photos and clips of one AI alarm (JT/T 808 active safety, T/JSATL12):
 * 0x1210 list of files, then per file 0x1211 (file starts), raw "01cd" data packets and 0x1212 (file sent).
 * The server answers 0x1212 with 0x9212: done, or the missing parts to send again.
 */
public class Jt808AttachmentProtocolDecoder extends BaseMediaProtocolDecoder {

    private static final Logger LOGGER = LoggerFactory.getLogger(Jt808AttachmentProtocolDecoder.class);

    public static final int MSG_ALARM_FILES = 0x1210;
    public static final int MSG_FILE_START = 0x1211;
    public static final int MSG_FILE_END = 0x1212;
    public static final int MSG_FILE_END_RESPONSE = 0x9212;
    public static final int MSG_GENERAL_RESPONSE = 0x8001;

    private static final int MAX_FILE_SIZE = 32 * 1024 * 1024;

    private static final class FileData {
        private final int type;
        private final byte[] data;
        private final TreeMap<Integer, Integer> parts = new TreeMap<>(); // offset to length

        private FileData(int type, int size) {
            this.type = type;
            this.data = new byte[size];
        }

        private List<int[]> missing() {
            List<int[]> result = new ArrayList<>();
            int position = 0;
            for (var part : parts.entrySet()) {
                if (part.getKey() > position) {
                    result.add(new int[] {position, part.getKey() - position});
                }
                position = Math.max(position, part.getKey() + part.getValue());
            }
            if (position < data.length) {
                result.add(new int[] {position, data.length - position});
            }
            return result;
        }
    }

    private CameraAlarms cameraAlarms;
    private MediaManager mediaManager;

    private String label;
    private String kind;
    private final Map<String, FileData> files = new HashMap<>();

    public Jt808AttachmentProtocolDecoder(Protocol protocol) {
        super(protocol);
    }

    @Inject
    public void setCameraAlarms(CameraAlarms cameraAlarms) {
        this.cameraAlarms = cameraAlarms;
    }

    @Inject
    public void setMediaManager(MediaManager mediaManager) {
        super.setMediaManager(mediaManager);
        this.mediaManager = mediaManager;
    }

    private static ByteBuf formatMessage(int type, Integer version, ByteBuf id, ByteBuf data) {
        ByteBuf message = Unpooled.buffer();
        message.writeShort(type);
        int attribute = data.readableBytes();
        if (version != null) {
            attribute |= 0x4000;
        }
        message.writeShort(attribute);
        if (version != null) {
            message.writeByte(version);
        }
        message.writeBytes(id, id.readerIndex(), id.readableBytes());
        message.writeShort(0); // serial number
        message.writeBytes(data);
        data.release();
        message.writeByte(Checksum.xor(message.nioBuffer()));

        ByteBuf result = Unpooled.buffer();
        result.writeByte(0x7e);
        while (message.isReadable()) {
            int b = message.readUnsignedByte();
            if (b == 0x7e || b == 0x7d) {
                result.writeByte(0x7d);
                result.writeByte(b == 0x7e ? 0x02 : 0x01);
            } else {
                result.writeByte(b);
            }
        }
        message.release();
        result.writeByte(0x7e);
        return result;
    }

    private void send(Channel channel, SocketAddress remoteAddress, ByteBuf message) {
        if (channel != null) {
            channel.writeAndFlush(new NetworkMessage(message, remoteAddress));
        } else {
            message.release();
        }
    }

    private static ByteBuf generalResponse(Integer version, ByteBuf id, int index, int type) {
        ByteBuf data = Unpooled.buffer();
        data.writeShort(index);
        data.writeShort(type);
        data.writeByte(0); // success
        return formatMessage(MSG_GENERAL_RESPONSE, version, id, data);
    }

    // the file list fits exactly when the terminal id and alarm label have the right lengths
    private static boolean fits(ByteBuf body, int idLength, int labelLength) {
        int index = body.readerIndex() + idLength + labelLength + 32 + 1;
        if (index >= body.writerIndex()) {
            return false;
        }
        int count = body.getUnsignedByte(index++);
        for (int i = 0; i < count; i++) {
            if (index >= body.writerIndex()) {
                return false;
            }
            index += 1 + body.getUnsignedByte(index) + 4;
        }
        return index == body.writerIndex();
    }

    private static String readName(ByteBuf buf) {
        int length = buf.readUnsignedByte();
        return buf.readCharSequence(length, StandardCharsets.US_ASCII).toString().trim();
    }

    @Override
    protected Object decode(Channel channel, SocketAddress remoteAddress, Object msg) throws Exception {

        ByteBuf buf = (ByteBuf) msg;

        if (buf.getInt(buf.readerIndex()) == Jt808AttachmentFrameDecoder.DATA_MARK) {
            buf.skipBytes(4);
            String name = buf.readCharSequence(50, StandardCharsets.US_ASCII).toString().replace("\0", "").trim();
            long offset = buf.readUnsignedInt();
            long length = buf.readUnsignedInt();
            FileData file = files.get(name);
            if (file != null && offset + length <= file.data.length && length <= buf.readableBytes()) {
                buf.readBytes(file.data, (int) offset, (int) length);
                file.parts.merge((int) offset, (int) length, Integer::max);
            }
            return null;
        }

        buf.readUnsignedByte(); // 0x7e
        int type = buf.readUnsignedShort();
        int attribute = buf.readUnsignedShort();
        Integer version = BitUtil.check(attribute, 14) ? (int) buf.readUnsignedByte() : null;
        ByteBuf id = buf.readSlice(version != null ? 10 : 6);
        int index = buf.readUnsignedShort();
        if (BitUtil.check(attribute, 13)) {
            buf.skipBytes(4); // packet count and number
        }
        int bodyLength = Math.min(BitUtil.to(attribute, 10), buf.readableBytes() - 2);
        ByteBuf body = buf.readSlice(Math.max(bodyLength, 0));

        switch (type) {
            case MSG_ALARM_FILES -> {
                send(channel, remoteAddress, generalResponse(version, id, index, type));
                int idLength = fits(body, 7, 16) ? 7 : 30;
                int labelLength = idLength == 7 ? 16 : 40;
                body.skipBytes(idLength);
                label = ByteBufUtil.hexDump(body.readSlice(labelLength));
                CameraAlarms.Request request = cameraAlarms != null ? cameraAlarms.find(label) : null;
                String uniqueId = Jt808ProtocolDecoder.decodeId(id);
                DeviceSession deviceSession = request != null
                        ? getDeviceSession(channel, remoteAddress, request.uniqueId())
                        : getDeviceSession(channel, remoteAddress, uniqueId, uniqueId.replaceFirst("^0+", ""));
                kind = request != null ? request.kind() : null;
                LOGGER.info("Alarm files from {}: {} ({})", deviceSession != null ? deviceSession.getUniqueId()
                        : uniqueId, kind != null ? kind : "capture", label);
            }
            case MSG_FILE_START -> {
                String name = readName(body);
                int fileType = body.readUnsignedByte();
                long size = body.readUnsignedInt();
                if (size > 0 && size <= MAX_FILE_SIZE) {
                    files.put(name, new FileData(fileType, (int) size));
                }
                send(channel, remoteAddress, generalResponse(version, id, index, type));
            }
            case MSG_FILE_END -> {
                String name = readName(body);
                int fileType = body.readUnsignedByte();
                FileData file = files.get(name);
                List<int[]> missing = file != null ? file.missing() : List.of();
                ByteBuf data = Unpooled.buffer();
                data.writeByte(name.length());
                data.writeCharSequence(name, StandardCharsets.US_ASCII);
                data.writeByte(fileType);
                if (missing.isEmpty() || missing.size() > 255) {
                    data.writeByte(0); // done
                    data.writeByte(0);
                } else {
                    data.writeByte(1); // send these parts again
                    data.writeByte(missing.size());
                    for (int[] part : missing) {
                        data.writeInt(part[0]);
                        data.writeInt(part[1]);
                    }
                }
                send(channel, remoteAddress, formatMessage(MSG_FILE_END_RESPONSE, version, id, data));
                if (file != null && missing.isEmpty()) {
                    files.remove(name);
                    return saveFile(channel, remoteAddress, name, file);
                }
            }
            default -> send(channel, remoteAddress, generalResponse(version, id, index, type));
        }

        return null;
    }

    private Position saveFile(Channel channel, SocketAddress remoteAddress, String name, FileData file) {
        DeviceSession deviceSession = getDeviceSession(channel, remoteAddress);
        if (deviceSession == null || mediaManager == null) {
            return null;
        }
        String extension = name.contains(".") ? name.substring(name.lastIndexOf('.') + 1).toLowerCase() : "";
        boolean picture = file.type == 0x00 || extension.equals("jpg") || extension.equals("jpeg");
        boolean video = file.type == 0x02 || extension.equals("mp4") || extension.equals("h264");
        if (!picture && !video) {
            return null; // audio, text and other files are not shown anywhere
        }
        ByteBuf content = Unpooled.wrappedBuffer(file.data);
        String saved = picture
                ? mediaManager.writeSharedFile(deviceSession.getUniqueId(), content, "jpg")
                : mediaManager.writeFile(
                        deviceSession.getUniqueId(), content, extension.isEmpty() ? "mp4" : extension);
        if (saved == null) {
            return null;
        }

        Position position = new Position("jt808"); // commands keep going to the camera's main connection
        position.setDeviceId(deviceSession.getDeviceId());
        getLastLocation(position, null);
        position.set(picture ? Position.KEY_IMAGE : Position.KEY_VIDEO, saved);
        position.set("alarmLabel", label);
        if (kind != null) {
            position.set("cameraAlarm", kind);
        }
        if (picture && cameraAlarms != null && label != null) {
            String alarm = cameraAlarms.takeAlarm(label);
            if (alarm != null) {
                position.addAlarm(alarm); // one notification, with this photo
            }
        }
        return position;
    }

}
