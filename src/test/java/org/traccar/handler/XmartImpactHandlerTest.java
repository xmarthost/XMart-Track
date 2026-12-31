package org.traccar.handler;

import org.junit.jupiter.api.Test;
import org.traccar.model.Position;

import java.util.Date;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

public class XmartImpactHandlerTest {

    private static Position position(String protocol, double knots, long time, String alarm) {
        Position position = new Position(protocol);
        position.setSpeed(knots);
        position.setFixTime(new Date(time));
        if (alarm != null) {
            position.set(Position.KEY_ALARM, alarm);
        }
        return position;
    }

    @Test
    public void testShockSensorAccident() {
        long now = 1_800_000_000_000L;
        // driving at 60 km/h: harsh braking
        Position driving = position("gt06", 32, now, Position.ALARM_ACCIDENT);
        XmartImpactHandler.apply(driving, null);
        assertEquals(Position.ALARM_BRAKING, driving.getString(Position.KEY_ALARM));
        // stopped by the brake: the point before was moving
        Position stopped = position("gt06", 0, now, Position.ALARM_ACCIDENT);
        XmartImpactHandler.apply(stopped, position("gt06", 20, now - 10_000, null));
        assertEquals(Position.ALARM_BRAKING, stopped.getString(Position.KEY_ALARM));
        // parked: a shock
        Position parked = position("gt06", 0, now, Position.ALARM_ACCIDENT + "," + Position.ALARM_SOS);
        XmartImpactHandler.apply(parked, position("gt06", 0, now - 10_000, null));
        assertEquals(Position.ALARM_VIBRATION + "," + Position.ALARM_SOS, parked.getString(Position.KEY_ALARM));
        // other trackers (e.g. dash cams with a real collision sensor) and other alarms stay as they are
        Position camera = position("jt808", 30, now, Position.ALARM_ACCIDENT);
        XmartImpactHandler.apply(camera, null);
        assertEquals(Position.ALARM_ACCIDENT, camera.getString(Position.KEY_ALARM));
        Position none = position("gt06", 30, now, null);
        XmartImpactHandler.apply(none, null);
        assertNull(none.getString(Position.KEY_ALARM));
    }

}
