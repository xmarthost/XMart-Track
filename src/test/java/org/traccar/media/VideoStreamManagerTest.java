package org.traccar.media;

import io.netty.buffer.ByteBufUtil;
import io.netty.buffer.Unpooled;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

public class VideoStreamManagerTest {

    private static final String SPS = "0000000167420020e900a00b7420";
    private static final String PPS = "0000000168ce06e2";
    private static final String IDR = "0000000165b8000004000000";
    private static final String P_FRAME = "0000000141e2400010";

    private static boolean isKey(String hex, boolean isH265) {
        return VideoStreamManager.isKeyFrame(Unpooled.wrappedBuffer(ByteBufUtil.decodeHexDump(hex)), isH265);
    }

    @Test
    public void testKeyFrameDetection() {
        assertTrue(isKey(SPS, false));
        assertTrue(isKey(IDR, false));
        assertFalse(isKey(P_FRAME, false));
        assertTrue(isKey("0000000126010a", true));
        assertFalse(isKey("000000010201", true));
    }

    @Test
    public void testCameraMarksEveryFrameAsP() {
        // some cameras send SPS, PPS and the picture one by one, all marked as P frames
        var manager = new VideoStreamManager();
        for (int second = 0; second < 3; second++) {
            long time = second * 1000L;
            for (String part : new String[] {SPS, PPS, IDR}) {
                manager.handleFrame(1, 1, Unpooled.wrappedBuffer(ByteBufUtil.decodeHexDump(part)), time, false, 98);
            }
            for (int frame = 1; frame < 25; frame++) {
                manager.handleFrame(
                        1, 1, Unpooled.wrappedBuffer(ByteBufUtil.decodeHexDump(P_FRAME)), time + frame * 40, false, 98);
            }
        }
        manager.handleFrame(1, 1, Unpooled.wrappedBuffer(ByteBufUtil.decodeHexDump(SPS)), 3000, false, 98);
        manager.handleFrame(1, 1, Unpooled.wrappedBuffer(ByteBufUtil.decodeHexDump(P_FRAME)), 3040, false, 98);
        assertTrue(manager.getPlaylist(1, 1).contains("0.ts"));
        assertTrue(manager.getPlaylist(1, 1).contains("2.ts"));
        assertNotNull(manager.getSegment(1, 1, 0));
    }

}
