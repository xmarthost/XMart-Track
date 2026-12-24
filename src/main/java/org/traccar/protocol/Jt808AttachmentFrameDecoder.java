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
import io.netty.buffer.Unpooled;
import io.netty.channel.Channel;
import io.netty.channel.ChannelHandlerContext;
import org.traccar.BaseFrameDecoder;
import org.traccar.BaseProtocol;

/**
 * Two kinds of frames on one connection: JT/T 808 messages between 0x7e marks (escaped), and raw file
 * data packets that start with "01cd" (0x30316364), a 50 byte file name, offset and length.
 */
public class Jt808AttachmentFrameDecoder extends BaseFrameDecoder {

    public static final int DATA_MARK = 0x30316364;
    public static final int DATA_HEADER = 4 + 50 + 4 + 4;

    public Jt808AttachmentFrameDecoder() {
        super(BaseProtocol.MAX_FRAME_LENGTH_LARGE);
    }

    @Override
    protected Object decode(ChannelHandlerContext ctx, Channel channel, ByteBuf buf) throws Exception {

        while (buf.readableBytes() >= 4) {
            int start = buf.readerIndex();
            if (buf.getInt(start) == DATA_MARK) {
                if (buf.readableBytes() < DATA_HEADER) {
                    return null;
                }
                long length = buf.getUnsignedInt(start + 4 + 50 + 4);
                if (length > BaseProtocol.MAX_FRAME_LENGTH_LARGE) {
                    buf.skipBytes(4); // broken packet
                    continue;
                }
                if (buf.readableBytes() < DATA_HEADER + length) {
                    return null;
                }
                return buf.readRetainedSlice(DATA_HEADER + (int) length);
            }
            if (buf.getUnsignedByte(start) == 0x7e) {
                int end = buf.indexOf(start + 1, buf.writerIndex(), (byte) 0x7e);
                if (end < 0) {
                    return null;
                }
                if (end == start + 1) {
                    buf.skipBytes(1); // two marks in a row: the first one ended an earlier message
                    continue;
                }
                ByteBuf result = Unpooled.buffer(end + 1 - start);
                while (buf.readerIndex() <= end) {
                    int b = buf.readUnsignedByte();
                    if (b == 0x7d && buf.readerIndex() <= end) {
                        int ext = buf.readUnsignedByte();
                        result.writeByte(ext == 0x02 ? 0x7e : 0x7d);
                    } else {
                        result.writeByte(b);
                    }
                }
                return result;
            }
            buf.skipBytes(1);
        }
        return null;
    }

}
