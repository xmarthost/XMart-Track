package org.traccar.handler;

import org.junit.jupiter.api.Test;
import org.traccar.model.Device;
import org.traccar.model.Position;

import java.util.Date;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

public class XmartIgnitionHandlerTest {

    private static final long BASE = 1_796_000_000_000L;

    private static Device camera() {
        Device device = new Device();
        device.setModel("H20P 4CH Video");
        return device;
    }

    private static Position position(long seconds, double knots, boolean acc, Double power) {
        Position position = new Position();
        position.setFixTime(new Date(BASE + seconds * 1000));
        position.setSpeed(knots);
        position.set(Position.KEY_IGNITION, acc);
        if (power != null) {
            position.set(Position.KEY_POWER, power);
        }
        return position;
    }

    @Test
    public void testCameraWithAccAlwaysOn() {
        Device device = camera();
        Position driving = position(0, 20, true, null);
        XmartIgnitionHandler.apply(device, null, driving);
        assertTrue(driving.getBoolean(Position.KEY_IGNITION));

        // parked 2 minutes: still counted as engine on (traffic, short stop)
        Position shortStop = position(120, 0, true, null);
        XmartIgnitionHandler.apply(device, driving, shortStop);
        assertTrue(shortStop.getBoolean(Position.KEY_IGNITION));

        // parked 10 minutes with ACC still ON from the camera: engine off
        Position parked = position(600, 0, true, null);
        XmartIgnitionHandler.apply(device, shortStop, parked);
        assertFalse(parked.getBoolean(Position.KEY_IGNITION));
        assertTrue(parked.getBoolean(XmartIgnitionHandler.KEY_ACC_WIRE));
    }

    @Test
    public void testVoltage() {
        Device device = camera();
        Position idling = position(0, 0, true, 14.1);
        XmartIgnitionHandler.apply(device, null, idling);
        assertTrue(idling.getBoolean(Position.KEY_IGNITION));

        Position off = position(60, 0, true, 12.6);
        XmartIgnitionHandler.apply(device, idling, off);
        assertFalse(off.getBoolean(Position.KEY_IGNITION));

        Position truck = position(0, 0, true, 27.8);
        XmartIgnitionHandler.apply(device, null, truck);
        assertTrue(truck.getBoolean(Position.KEY_IGNITION));
    }

    @Test
    public void testNormalTrackerAndSetting() {
        Device tracker = new Device();
        tracker.setModel("WanWay G19S");
        Position parked = position(600, 0, true, null);
        XmartIgnitionHandler.apply(tracker, null, parked);
        assertTrue(parked.getBoolean(Position.KEY_IGNITION));

        Device camera = camera();
        camera.set(XmartIgnitionHandler.KEY_SOURCE, "acc");
        Position wire = position(600, 0, true, null);
        XmartIgnitionHandler.apply(camera, null, wire);
        assertTrue(wire.getBoolean(Position.KEY_IGNITION));

        // ACC OFF from the tracker is always trusted
        Position accOff = position(0, 15, false, 14.0);
        XmartIgnitionHandler.apply(camera(), null, accOff);
        assertFalse(accOff.getBoolean(Position.KEY_IGNITION));
        assertEquals(BASE, accOff.getLong(XmartIgnitionHandler.KEY_MOVED_AT));
    }

}
