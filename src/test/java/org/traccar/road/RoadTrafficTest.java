package org.traccar.road;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Path;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;

import static org.junit.jupiter.api.Assertions.assertEquals;

public class RoadTrafficTest {

    @Test
    public void testFleetMedian(@TempDir Path temp) {
        AtomicLong clock = new AtomicLong(1_767_000_000_000L);
        RoadSettings settings = new RoadSettings();
        RoadTraffic traffic = new RoadTraffic(temp, () -> settings,
                url -> CompletableFuture.failedFuture(new IllegalStateException("offline")), clock::get);
        assertEquals(-1, traffic.currentSpeed(5, 1, 31.5, 74.3), 0.01);
        traffic.observe(1, 5, 1, 20, clock.get());
        traffic.observe(1, 5, 1, 90, clock.get() + 1000); // same minute, ignored
        assertEquals(-1, traffic.currentSpeed(5, 1, 31.5, 74.3), 0.01);
        traffic.observe(2, 5, 1, 30, clock.get());
        assertEquals(25, traffic.currentSpeed(5, 1, 31.5, 74.3), 0.01);
        traffic.observe(3, 5, 1, 70, clock.get());
        assertEquals(30, traffic.currentSpeed(5, 1, 31.5, 74.3), 0.01);
        assertEquals(-1, traffic.currentSpeed(5, -1, 31.5, 74.3), 0.01); // other direction
        clock.addAndGet(11 * 60_000L);
        assertEquals(-1, traffic.currentSpeed(5, 1, 31.5, 74.3), 0.01);
    }

    @Test
    public void testFreeSpeed(@TempDir Path temp) {
        AtomicLong clock = new AtomicLong(1_767_000_000_000L);
        RoadTraffic traffic = new RoadTraffic(temp, RoadSettings::new,
                url -> CompletableFuture.failedFuture(new IllegalStateException("offline")), clock::get);
        for (int i = 0; i < 20; i++) {
            traffic.observe(i, 7, 1, i < 17 ? 50 : 100, clock.get() + i * 60_000L);
        }
        assertEquals(52.5, traffic.freeSpeed(7, 1), 0.01);
        traffic.saveFreeSpeeds();
        RoadTraffic loaded = new RoadTraffic(temp, RoadSettings::new,
                url -> CompletableFuture.failedFuture(new IllegalStateException("offline")), clock::get);
        assertEquals(52.5, loaded.freeSpeed(7, 1), 0.01);
        clock.addAndGet(15 * 24 * 3600_000L);
        assertEquals(-1, loaded.freeSpeed(7, 1), 0.01);
    }

    @Test
    public void testTomTom(@TempDir Path temp) {
        AtomicLong clock = new AtomicLong(1_767_000_000_000L);
        RoadSettings settings = new RoadSettings();
        settings.setTrafficProvider("tomtom");
        settings.setTrafficKey("k");
        settings.setMonthlyCap(2);
        AtomicInteger calls = new AtomicInteger();
        RoadTraffic traffic = new RoadTraffic(temp, () -> settings, url -> {
            calls.incrementAndGet();
            return CompletableFuture.completedFuture(
                    "{\"flowSegmentData\":{\"currentSpeed\":18,\"freeFlowSpeed\":55}}");
        }, clock::get);
        assertEquals(18, traffic.currentSpeed(9, 1, 31.5, 74.3), 0.01);
        assertEquals(55, traffic.freeSpeed(9, 1), 0.01);
        assertEquals(18, traffic.currentSpeed(9, 1, 31.5, 74.3), 0.01);
        assertEquals(1, calls.get()); // cached
        clock.addAndGet(4 * 60_000L);
        traffic.currentSpeed(9, 1, 31.5, 74.3);
        clock.addAndGet(4 * 60_000L);
        traffic.currentSpeed(9, 1, 31.5, 74.3);
        assertEquals(2, calls.get()); // monthly cap
        assertEquals(2, traffic.callsThisMonth());
    }

}
