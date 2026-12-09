package org.traccar.handler;

import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.time.Instant;
import java.util.Date;

import static org.junit.jupiter.api.Assertions.assertEquals;

public class TimeHandlerTest {

    @Test
    public void testAdjustRollover() {

        long currentTime = Instant.parse("2025-08-19T00:00:00Z").toEpochMilli();

        long invalidTime = currentTime - 1024 * Duration.ofDays(7).toMillis();
        long validTime = currentTime - Duration.ofDays(7).toMillis();

        assertEquals(currentTime, TimeHandler.adjustRollover(currentTime, new Date(invalidTime)).getTime());
        assertEquals(validTime, TimeHandler.adjustRollover(currentTime, new Date(validTime)).getTime());

    }

    @Test
    public void testInitialEpoch() {

        long currentTime = Instant.parse("2025-08-19T00:00:00Z").toEpochMilli();
        long epochTime = Instant.parse("1980-01-06T00:00:00Z").toEpochMilli();

        assertEquals(epochTime, TimeHandler.adjustRollover(currentTime, new Date(epochTime)).getTime());

    }

    @Test
    public void testLocalTime() {

        long now = Instant.parse("2026-12-09T07:21:43Z").toEpochMilli();

        // Pakistan local time sent as UTC (5 hours ahead, a few seconds late)
        long local = Instant.parse("2026-12-09T12:21:38Z").toEpochMilli();
        assertEquals(Instant.parse("2026-12-09T07:21:38Z").toEpochMilli(),
                TimeHandler.adjustLocalTime(now, new Date(local)).getTime());

        // India (GMT+5:30)
        long india = Instant.parse("2026-12-09T12:51:40Z").toEpochMilli();
        assertEquals(Instant.parse("2026-12-09T07:21:40Z").toEpochMilli(),
                TimeHandler.adjustLocalTime(now, new Date(india)).getTime());

        // a clock a few minutes fast and an old stored point stay as they are
        long fast = now + Duration.ofMinutes(5).toMillis();
        assertEquals(fast, TimeHandler.adjustLocalTime(now, new Date(fast)).getTime());
        long old = now - Duration.ofHours(3).toMillis();
        assertEquals(old, TimeHandler.adjustLocalTime(now, new Date(old)).getTime());

    }

}
