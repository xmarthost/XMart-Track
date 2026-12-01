package org.traccar.handler;

import org.junit.jupiter.api.Test;
import org.traccar.model.Position;

import java.util.Date;

import static org.junit.jupiter.api.Assertions.assertEquals;

public class XmartStateHandlerTest {

    private static Position position(long time, boolean motion, boolean ignition, double total) {
        Position position = new Position();
        position.setFixTime(new Date(time));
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
        assertEquals(1000L, p2.getLong(XmartStateHandler.KEY_SINCE));
        assertEquals(500.0, p2.getDouble(XmartStateHandler.KEY_TRIP_START));

        Position p3 = position(3000, false, true, 900); // stopped, engine on: idle
        XmartStateHandler.apply(p2, p3);
        assertEquals("idle", p3.getString(XmartStateHandler.KEY_STATE));
        assertEquals(3000L, p3.getLong(XmartStateHandler.KEY_STOP_SINCE));

        Position p4 = position(9000, false, false, 900); // engine off: static, stopped since 3000
        XmartStateHandler.apply(p3, p4);
        assertEquals("static", p4.getString(XmartStateHandler.KEY_STATE));
        assertEquals(9000L, p4.getLong(XmartStateHandler.KEY_SINCE));
        assertEquals(3000L, p4.getLong(XmartStateHandler.KEY_STOP_SINCE));
    }

}
