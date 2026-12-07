package org.traccar.handler;

import org.junit.jupiter.api.Test;
import org.traccar.model.Geofence;
import org.traccar.model.Position;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

public class XmartGeofenceCutTest {

    @Test
    public void testWantsCut() {
        Geofence geofence = new Geofence();
        assertFalse(XmartGeofenceCut.wantsCut(geofence));
        geofence.set(XmartGeofenceCut.KEY_CUT_ON_EXIT, true);
        assertTrue(XmartGeofenceCut.wantsCut(geofence));
        geofence.set(XmartGeofenceCut.KEY_PAUSED, true);
        assertFalse(XmartGeofenceCut.wantsCut(geofence));
        assertFalse(XmartGeofenceCut.wantsCut(null));
    }

    @Test
    public void testSafeSpeed() {
        Position position = new Position();
        position.setSpeed(10); // knots, 18.5 km/h
        assertTrue(XmartGeofenceCut.safeSpeed(position));
        position.setSpeed(30); // 55.6 km/h
        assertFalse(XmartGeofenceCut.safeSpeed(position));
    }

}
