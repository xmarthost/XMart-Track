package org.traccar.api.resource;

import org.junit.jupiter.api.Test;
import org.traccar.model.Position;

import java.util.Date;

import static org.junit.jupiter.api.Assertions.assertEquals;

public class XmartTrackResourceTest {

    @Test
    public void testPoint() {
        Position position = new Position();
        position.setFixTime(new Date(1_796_000_000_000L));
        position.setLatitude(31.5204123);
        position.setLongitude(74.3587);
        position.setSpeed(21.04);
        position.setCourse(89.6);
        position.setValid(true);
        position.set(Position.KEY_MOTION, true);
        position.set(Position.KEY_IGNITION, true);
        StringBuilder json = new StringBuilder();
        XmartTrackResource.append(json, position);
        assertEquals("[1796000000000,31.520412,74.358700,21.0,90,15]", json.toString());
    }

}
