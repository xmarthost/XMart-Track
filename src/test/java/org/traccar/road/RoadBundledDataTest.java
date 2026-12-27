package org.traccar.road;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.io.BufferedInputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.function.Predicate;
import java.util.zip.GZIPInputStream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** The real bundled data (src/main/resources/road): roads load, snap, and the owner's speed table applies. */
public class RoadBundledDataTest {

    private static InputStream resource(String name) {
        return RoadBundledDataTest.class.getClassLoader().getResourceAsStream("road/" + name);
    }

    private static RoadGraph graph;
    private static RoadLimits limits;
    private static RoadCities cities;

    private static synchronized void load() throws Exception {
        if (graph != null) {
            return;
        }
        try (InputStream input = resource("roads.json.gz")) {
            graph = RoadGraph.load(new GZIPInputStream(new BufferedInputStream(input, 1 << 16)));
        }
        try (InputStream input = resource("cities.json")) {
            cities = RoadCities.load(input);
        }
        List<RoadLimitRule> rules;
        try (InputStream input = resource("speed-limits.json")) {
            rules = new ObjectMapper().readValue(input, new TypeReference<List<RoadLimitRule>>() { });
        }
        RoadSettings settings = new RoadSettings();
        limits = new RoadLimits(() -> rules, () -> settings, cities);
    }

    /** the middle point of the first way matching, snapped back on the graph, and its car limit */
    private static int limitOf(Predicate<RoadGraph.Way> match, double south, double north) {
        for (int i = 0; i < graph.wayCount(); i++) {
            RoadGraph.Way way = graph.way(i);
            if (!match.test(way) || way.nodes().length < 2) {
                continue;
            }
            int node = way.nodes()[way.nodes().length / 2];
            double lat = graph.latitude(node);
            double lon = graph.longitude(node);
            if (lat < south || lat > north) {
                continue;
            }
            RoadGraph.Snap snap = graph.snap(lat, lon, 0, false, i, 40);
            assertNotNull(snap);
            return limits.at(graph.way(snap.way()), lat, lon, false).kmh();
        }
        throw new AssertionError("no matching way");
    }

    private static boolean named(RoadGraph.Way way, String text) {
        return way.label() != null && way.label().toLowerCase().contains(text);
    }

    @Test
    public void testOwnersSpeedTable() throws Exception {
        load();
        assertTrue(graph.wayCount() > 10000);
        assertEquals("Lahore", cities.at(31.52, 74.35).name());
        assertEquals("Islamabad", cities.at(33.70, 73.05).name());
        assertEquals("Rawalpindi", cities.at(33.60, 73.05).name());
        assertEquals(120, limitOf(w -> "M-2".equals(w.ref()) && "motorway".equals(w.highway()), 32.0, 33.0));
        assertEquals(100, limitOf(w -> named(w, "ring road") && !w.link(), 31.3, 31.7));
        assertEquals(60, limitOf(w -> named(w, "canal") && !w.link(), 31.4, 31.6));
        assertEquals(60, limitOf(w -> named(w, "jail road"), 31.4, 31.6));
        assertEquals(80, limitOf(w -> named(w, "islamabad expressway") && !w.link(), 33.6, 33.7));
    }

    @Test
    public void testTwinCitiesCameras() throws Exception {
        for (String city : List.of("islamabad", "rawalpindi")) {
            try (InputStream input = getClass().getClassLoader().getResourceAsStream("road/cameras-" + city + ".csv")) {
                assertNotNull(input, city);
                var cameras = RoadCsv.parseCameras(
                        new InputStreamReader(input, StandardCharsets.UTF_8), city);
                assertTrue(cameras.size() > 100, city + " " + cameras.size());
                assertTrue(cameras.stream().allMatch(c -> c.getLatitude() > 33.4 && c.getLatitude() < 33.85), city);
            }
        }
    }

    @Test
    public void testSnapIsFast() throws Exception {
        load();
        long start = System.nanoTime();
        int found = 0;
        for (int i = 0; i < 20000; i++) {
            double lat = 31.45 + (i % 100) * 0.002;
            double lon = 74.25 + (i / 100) * 0.001;
            if (graph.snap(lat, lon, (i * 37) % 360, true, -1, 40) != null) {
                found++;
            }
        }
        long ms = (System.nanoTime() - start) / 1_000_000;
        assertTrue(found > 0);
        assertTrue(ms < 5000, "20000 snaps took " + ms + " ms");
    }
}
