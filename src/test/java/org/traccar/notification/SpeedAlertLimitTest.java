package org.traccar.notification;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

public class SpeedAlertLimitTest {

    private static final long MINUTE = 60_000L;
    private static final long T0 = 1_800_000_000_000L;

    @BeforeEach
    public void reset() {
        SpeedAlertLimit.clear();
    }

    @Test
    public void testTwoThenFifteenMinutes() {
        assertTrue(SpeedAlertLimit.allow(1, T0));
        // the same alert reaching more phones / WhatsApp a few seconds later
        assertTrue(SpeedAlertLimit.allow(1, T0 + 5_000));
        assertTrue(SpeedAlertLimit.allow(1, T0 + 3 * MINUTE));
        // two within 10 minutes: quiet for 15 minutes after the second
        assertFalse(SpeedAlertLimit.allow(1, T0 + 5 * MINUTE));
        assertFalse(SpeedAlertLimit.allow(1, T0 + 17 * MINUTE));
        // another vehicle is not affected
        assertTrue(SpeedAlertLimit.allow(2, T0 + 5 * MINUTE));
        assertTrue(SpeedAlertLimit.allow(1, T0 + 18 * MINUTE));
        // the 18-minute alert came 15 minutes after the previous one: the next may come at once
        assertTrue(SpeedAlertLimit.allow(1, T0 + 19 * MINUTE));
        // now two within 10 minutes again (18, 19)
        assertFalse(SpeedAlertLimit.allow(1, T0 + 25 * MINUTE));
        assertTrue(SpeedAlertLimit.allow(1, T0 + 34 * MINUTE));
    }

    @Test
    public void testAlertsFarApartAlwaysGo() {
        for (int i = 0; i < 5; i++) {
            assertTrue(SpeedAlertLimit.allow(7, T0 + i * 11 * MINUTE));
        }
    }

}
