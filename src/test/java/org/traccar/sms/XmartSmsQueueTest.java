package org.traccar.sms;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

public class XmartSmsQueueTest {

    @BeforeEach
    public void reset() {
        XmartSmsQueue.clearForTest();
    }

    @Test
    public void testFlow() throws Exception {
        long id = XmartSmsQueue.enqueue("03001234567", "ACC ON");
        XmartSmsQueue.enqueue("03331234567", "ACC OFF");
        var taken = XmartSmsQueue.take(0, 10);
        assertEquals(2, taken.size());
        assertEquals(XmartSmsQueue.STATUS_SENDING, taken.get(0).status());
        assertTrue(XmartSmsQueue.take(0, 10).isEmpty()); // leased, not offered twice
        assertTrue(XmartSmsQueue.report(id, XmartSmsQueue.STATUS_DELIVERED, null));
        assertTrue(XmartSmsQueue.report(id, XmartSmsQueue.STATUS_SENT, null));
        assertEquals(XmartSmsQueue.STATUS_DELIVERED, XmartSmsQueue.history(10).get(1).status());
        assertFalse(XmartSmsQueue.report(id, "bogus", null));
        assertEquals(2, XmartSmsQueue.history(10).size());
        assertEquals("ACC OFF", XmartSmsQueue.history(10).get(0).message()); // newest first
    }

    @Test
    public void testLongPollWakesUp() throws Exception {
        Thread producer = new Thread(() -> {
            try {
                Thread.sleep(200);
            } catch (InterruptedException ignored) {
                return;
            }
            XmartSmsQueue.enqueue("03001234567", "Alarm");
        });
        producer.start();
        long start = System.currentTimeMillis();
        var taken = XmartSmsQueue.take(5000, 10);
        assertEquals(1, taken.size());
        assertTrue(System.currentTimeMillis() - start < 4000);
        producer.join();
    }

    @Test
    public void testPushLease() throws Exception {
        XmartSmsQueue.clearForTest();
        long id = XmartSmsQueue.enqueue("+923001234567", "pushed");
        XmartSmsQueue.markPushed(id, 60_000);
        org.junit.jupiter.api.Assertions.assertTrue(XmartSmsQueue.take(0, 10).isEmpty());
        XmartSmsQueue.release(id); // the push failed: the long poll takes it at once
        org.junit.jupiter.api.Assertions.assertEquals(1, XmartSmsQueue.take(0, 10).size());
    }

}
