package org.traccar.handler;

import org.junit.jupiter.api.Test;
import org.traccar.model.Position;

import java.util.Date;

import static org.junit.jupiter.api.Assertions.assertEquals;

public class XmartStateHandlerTest {

    private static final long BASE = 1_796_000_000_000L; // 2026

    private static Position position(long time, boolean motion, boolean ignition, double total) {
        Position position = new Position();
        position.setFixTime(new Date(time < 100_000 ? BASE + time : time));
        position.set(Position.KEY_MOTION, motion);
        position.set(Position.KEY_IGNITION, ignition);
        position.set(Position.KEY_TOTAL_DISTANCE, total);
        return position;
    }

    @Test
    public void testStates() {
        Position p1 = position(1000, true, true, 500);
        XmartStateHandler.apply(null, p1);
        assertEquals("moving", p1.getString(XmartStateHandler.KEY_STATE));
        assertEquals(500.0, p1.getDouble(XmartStateHandler.KEY_TRIP_START));

        Position p2 = position(2000, true, true, 900);
        XmartStateHandler.apply(p1, p2);
        assertEquals(BASE + 1000L, p2.getLong(XmartStateHandler.KEY_SINCE));
        assertEquals(500.0, p2.getDouble(XmartStateHandler.KEY_TRIP_START));

        // stopped at a signal, engine on: still moving for a short while
        Position p3 = position(3000, false, true, 900);
        XmartStateHandler.apply(p2, p3);
        assertEquals("moving", p3.getString(XmartStateHandler.KEY_STATE));
        assertEquals(BASE + 1000L, p3.getLong(XmartStateHandler.KEY_SINCE));
        Position p3b = position(BASE + 3000 + 120_000, false, true, 900);
        XmartStateHandler.apply(p3, p3b);
        assertEquals("moving", p3b.getString(XmartStateHandler.KEY_STATE));

        // stopped longer: idle since the moment it stopped
        Position p3c = position(BASE + 3000 + 200_000, false, true, 900);
        XmartStateHandler.apply(p3b, p3c);
        assertEquals("idle", p3c.getString(XmartStateHandler.KEY_STATE));
        assertEquals(BASE + 3000L, p3c.getLong(XmartStateHandler.KEY_SINCE));
        assertEquals(BASE + 3000L, p3c.getLong(XmartStateHandler.KEY_STOP_SINCE));

        // drives on after a short stop: the same drive
        Position p3d = position(BASE + 3000 + 10_000, true, true, 950);
        XmartStateHandler.apply(p3b, p3d);
        assertEquals(BASE + 1000L, p3d.getLong(XmartStateHandler.KEY_SINCE));
        assertEquals(500.0, p3d.getDouble(XmartStateHandler.KEY_TRIP_START));

        Position p4 = position(BASE + 900_000, false, false, 900); // engine off: static, stopped since 3000
        XmartStateHandler.apply(p3c, p4);
        assertEquals("static", p4.getString(XmartStateHandler.KEY_STATE));
        assertEquals(BASE + 900_000L, p4.getLong(XmartStateHandler.KEY_SINCE));
        assertEquals(BASE + 3000L, p4.getLong(XmartStateHandler.KEY_STOP_SINCE));
    }

    @Test
    public void testNoGpsFixYet() {
        long gpsEpoch = 315_964_800_000L; // 1980-01-06: what a new tracker without a fix reports
        long now = 1_796_000_000_000L;
        Position p1 = position(gpsEpoch, false, false, 0);
        p1.setServerTime(new Date(now));
        XmartStateHandler.apply(null, p1);
        assertEquals(now, p1.getLong(XmartStateHandler.KEY_STOP_SINCE));

        // an old 1980 state is not carried over
        Position old = position(gpsEpoch, false, false, 0);
        old.set(XmartStateHandler.KEY_STATE, "static");
        old.set(XmartStateHandler.KEY_SINCE, gpsEpoch);
        old.set(XmartStateHandler.KEY_STOP_SINCE, gpsEpoch);
        Position p2 = position(now + 1000, false, false, 0);
        XmartStateHandler.apply(old, p2);
        assertEquals(now + 1000, p2.getLong(XmartStateHandler.KEY_SINCE));
        assertEquals(now + 1000, p2.getLong(XmartStateHandler.KEY_STOP_SINCE));
    }

}
