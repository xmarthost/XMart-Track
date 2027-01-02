package org.traccar.handler;

import org.junit.jupiter.api.Test;
import org.traccar.model.Position;

import java.util.Date;
import java.util.HashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

public class XmartImpactHandlerTest {

    private static final long NOW = 1_800_000_000_000L;

    private static Position position(String protocol, double kmh, long time, String alarm) {
        Position position = new Position(protocol);
        position.setDeviceId(1);
        position.setSpeed(kmh / 1.852);
        position.setFixTime(new Date(time));
        if (alarm != null) {
            position.set(Position.KEY_ALARM, alarm);
        }
        return position;
    }

    @Test
    public void testRealHarshBraking() {
        Map<Long, Long> pending = new HashMap<>();
        // 50 km/h, then stopped with the jolt: harsh braking at once
        Position stop = position("gt06", 0, NOW, Position.ALARM_ACCIDENT);
        XmartImpactHandler.apply(stop, position("gt06", 50, NOW - 8_000, null), pending);
        assertEquals(Position.ALARM_BRAKING, stop.getString(Position.KEY_ALARM));
        // jolt at 45 km/h, the stop comes in the next packet 10 s later
        Position jolt = position("gt06", 45, NOW, Position.ALARM_BRAKING);
        XmartImpactHandler.apply(jolt, position("gt06", 48, NOW - 5_000, null), pending);
        assertNull(jolt.getString(Position.KEY_ALARM));
        Position after = position("gt06", 3, NOW + 10_000, null);
        XmartImpactHandler.apply(after, jolt, pending);
        assertEquals(Position.ALARM_BRAKING, after.getString(Position.KEY_ALARM));
    }

    @Test
    public void testNoAlarmForEngineStartOrSlowBrake() {
        Map<Long, Long> pending = new HashMap<>();
        // engine started while parked
        Position start = position("gt06", 0, NOW, Position.ALARM_ACCIDENT);
        XmartImpactHandler.apply(start, position("gt06", 0, NOW - 60_000, null), pending);
        assertNull(start.getString(Position.KEY_ALARM));
        // a brake at 12 km/h
        Position slow = position("gt06", 2, NOW, Position.ALARM_BRAKING);
        XmartImpactHandler.apply(slow, position("gt06", 12, NOW - 5_000, null), pending);
        assertNull(slow.getString(Position.KEY_ALARM));
        // a pothole at 60 km/h: the car drives on
        Position pothole = position("gt06", 60, NOW, Position.ALARM_ACCIDENT + "," + Position.ALARM_SOS);
        XmartImpactHandler.apply(pothole, position("gt06", 58, NOW - 5_000, null), pending);
        assertEquals(Position.ALARM_SOS, pothole.getString(Position.KEY_ALARM));
        Position driving = position("gt06", 55, NOW + 10_000, null);
        XmartImpactHandler.apply(driving, pothole, pending);
        assertNull(driving.getString(Position.KEY_ALARM));
        // stopping much later (traffic light after a minute): no alarm
        Position light = position("gt06", 0, NOW + 70_000, null);
        XmartImpactHandler.apply(light, driving, pending);
        assertNull(light.getString(Position.KEY_ALARM));
    }

    @Test
    public void testOtherTrackersUnchanged() {
        Position camera = position("jt808", 30, NOW, Position.ALARM_ACCIDENT);
        XmartImpactHandler.apply(camera, null, new HashMap<>());
        assertEquals(Position.ALARM_ACCIDENT, camera.getString(Position.KEY_ALARM));
    }

}
