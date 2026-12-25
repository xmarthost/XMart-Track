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
package org.traccar.protocol;

import io.netty.buffer.ByteBuf;
import io.netty.buffer.CompositeByteBuf;
import io.netty.buffer.Unpooled;
import io.netty.channel.Channel;
import io.netty.channel.ChannelHandlerContext;
import io.netty.handler.codec.TooLongFrameException;
import org.traccar.BaseMediaProtocolDecoder;
import org.traccar.Protocol;
import org.traccar.helper.BitUtil;
import org.traccar.helper.StringUtil;
import org.traccar.media.VideoStreamManager;
import org.traccar.model.Pair;
import org.traccar.session.DeviceSession;

import jakarta.inject.Inject;
import java.net.SocketAddress;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

public class Jt1078ProtocolDecoder extends BaseMediaProtocolDecoder {

    private static final int MAX_FRAME_SIZE = 10 * 1024 * 1024;

    private VideoStreamManager streamManager;

    // a frame split into several packets is put together here, per camera: some cameras send
    // all their cameras over one link, mixing the packets of CH1 and CH2
    private static final class PartialFrame {
        private final CompositeByteBuf buffer = Unpooled.compositeBuffer();
        private int dataType;
        private long timestamp;
        private int payloadType;
    }

    private final Map<Integer, PartialFrame> frames = new HashMap<>();

    private final Set<Pair<Long, Integer>> streams = new HashSet<>();

    public Jt1078ProtocolDecoder(Protocol protocol) {
        super(protocol);
    }

    @Inject
    public void setStreamManager(VideoStreamManager streamManager) {
        this.streamManager = streamManager;
    }

    @Override
    protected Object decode(
            Channel channel, SocketAddress remoteAddress, Object msg) throws Exception {

        ByteBuf buf = (ByteBuf) msg;

        buf.readUnsignedInt(); // header
        buf.readUnsignedByte(); // V/P/X/CC
        int payloadType = buf.readUnsignedByte() & 0x7F; // M/PT
        buf.readUnsignedShort(); // index

        int idLength = buf.getUnsignedShort(buf.readerIndex()) == 0 ? 10 : 6;
        String uniqueId = Jt808ProtocolDecoder.decodeId(buf.readSlice(idLength));
        int videoChannel = buf.readUnsignedByte();
        int rawType = buf.readUnsignedByte();
        int dataType = BitUtil.from(rawType, 4);
        int subpackageType = BitUtil.to(rawType, 4);
        long timestamp = buf.readLong();

        if (dataType <= 2) {
            buf.skipBytes(4); // i-frame interval + frame interval
        }

        int bodyLength = buf.readUnsignedShort();

        if (bodyLength == 0 || dataType > 3) {
            return null;
        }

        String strippedId = StringUtil.stripLeading('0', uniqueId);
        DeviceSession deviceSession = uniqueId.equals(strippedId)
                ? getDeviceSession(channel, remoteAddress, uniqueId)
                : getDeviceSession(channel, remoteAddress, strippedId, uniqueId);
        if (deviceSession == null) {
            return null;
        }

        long streamDeviceId = deviceSession.getDeviceId();
        if (!streamManager.isWatched(streamDeviceId, videoChannel)) {
            // nobody is watching any more: closing the link makes the camera stop sending,
            // unless another camera on the same link is still being watched
            boolean otherWatched = streams.stream()
                    .anyMatch(s -> s.second() != videoChannel && streamManager.isWatched(s.first(), s.second()));
            if (!otherWatched && channel != null) {
                channel.close();
            }
            return null;
        }
        streams.add(new Pair<>(streamDeviceId, videoChannel));

        if (dataType == 3) {
            // sound: small frames, sent whole
            if (subpackageType == 0) {
                streamManager.handleAudio(
                        streamDeviceId, videoChannel, buf.readSlice(bodyLength), timestamp, payloadType);
            }
            return null;
        }

        ByteBuf body = buf.readRetainedSlice(bodyLength);

        try {
            if (subpackageType == 0) {
                PartialFrame stale = frames.remove(videoChannel);
                if (stale != null) {
                    stale.buffer.release();
                }
                streamManager.handleFrame(streamDeviceId, videoChannel, body, timestamp, dataType == 0, payloadType);
            } else if (subpackageType == 1) {
                PartialFrame frame = new PartialFrame();
                frame.buffer.addComponent(true, body.retain());
                frame.dataType = dataType;
                frame.timestamp = timestamp;
                frame.payloadType = payloadType;
                PartialFrame previous = frames.put(videoChannel, frame);
                if (previous != null) {
                    previous.buffer.release();
                }
            } else if (subpackageType == 3 || subpackageType == 2) {
                PartialFrame frame = frames.get(videoChannel);
                if (frame != null) {
                    if (bodyLength > MAX_FRAME_SIZE - frame.buffer.readableBytes()) {
                        frames.remove(videoChannel);
                        frame.buffer.release();
                        throw new TooLongFrameException();
                    }
                    frame.buffer.addComponent(true, body.retain());
                    if (subpackageType == 2) {
                        frames.remove(videoChannel);
                        try {
                            streamManager.handleFrame(
                                    streamDeviceId, videoChannel, frame.buffer,
                                    frame.timestamp, frame.dataType == 0, frame.payloadType);
                        } finally {
                            frame.buffer.release();
                        }
                    }
                }
            }
        } catch (TooLongFrameException e) {
            channel.close();
            throw e;
        } finally {
            body.release();
        }

        return null;
    }

    @Override
    public void channelInactive(ChannelHandlerContext ctx) throws Exception {
        super.channelInactive(ctx);
        for (Pair<Long, Integer> stream : streams) {
            streamManager.removeStream(stream.first(), stream.second());
        }
        streams.clear();
        for (PartialFrame frame : frames.values()) {
            frame.buffer.release();
        }
        frames.clear();
    }

}
