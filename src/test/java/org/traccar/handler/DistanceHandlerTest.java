package org.traccar.handler;

import org.junit.jupiter.api.Test;
import org.traccar.config.Config;
import org.traccar.model.Position;
import org.traccar.session.cache.CacheManager;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;

public class DistanceHandlerTest {

    @Test
    public void testCalculateDistance() {

        DistanceHandler distanceHandler = new DistanceHandler(new Config(), mock(CacheManager.class));

        Position position = new Position();
        distanceHandler.handlePosition(position, p -> {});

        assertEquals(0.0, position.getAttributes().get(Position.KEY_DISTANCE));
        assertEquals(0.0, position.getAttributes().get(Position.KEY_TOTAL_DISTANCE));

        position.set(Position.KEY_DISTANCE, 100);

        distanceHandler.handlePosition(position, p -> {});

        assertEquals(100.0, position.getAttributes().get(Position.KEY_DISTANCE));
        assertEquals(100.0, position.getAttributes().get(Position.KEY_TOTAL_DISTANCE));

    }

    @Test
    public void testNoDistanceFromZeroFix() {
        CacheManager cacheManager = mock(CacheManager.class);
        Position last = new Position();
        last.setDeviceId(1);
        last.set(Position.KEY_TOTAL_DISTANCE, 0.0);
        org.mockito.Mockito.when(cacheManager.getPosition(1)).thenReturn(last);
        DistanceHandler distanceHandler = new DistanceHandler(new Config(), cacheManager);

        Position position = new Position();
        position.setDeviceId(1);
        position.setLatitude(33.15367);
        position.setLongitude(73.788483);
        distanceHandler.handlePosition(position, p -> {});
        assertEquals(0.0, position.getAttributes().get(Position.KEY_TOTAL_DISTANCE));
    }

}
