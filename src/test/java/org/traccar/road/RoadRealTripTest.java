package org.traccar.road;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.io.BufferedInputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.zip.GZIPInputStream;

import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Trip replay on the real bundled data: a 15 km drive through Lahore along the real roads, with the real Safe City
 * camera list. Smart mode must stay short, and every camera alert must come 20-60 s before a camera.
 */
public class RoadRealTripTest {

    private static InputStream resource(String name) {
        return RoadRealTripTest.class.getClassLoader().getResourceAsStream("road/" + name);
    }

    @Test
    public void testLahoreDriveWithRealCameras() throws Exception {
        RoadGraph graph;
        try (InputStream input = resource("roads.json.gz")) {
            graph = RoadGraph.load(new GZIPInputStream(new BufferedInputStream(input, 1 << 16)));
        }
        RoadCities cities;
        try (InputStream input = resource("cities.json")) {
            cities = RoadCities.load(input);
        }
        List<RoadLimitRule> rules;
        try (InputStream input = resource("speed-limits.json")) {
            rules = new ObjectMapper().readValue(input, new TypeReference<List<RoadLimitRule>>() { });
        }
        List<RoadPoint> cameras;
        try (InputStream input = resource("cameras-lahore.csv")) {
            cameras = RoadCsv.parseCameras(new InputStreamReader(input, StandardCharsets.UTF_8), "Lahore");
        }
        assertTrue(cameras.size() > 150);

        // the start camera whose road ahead passes the most cameras
        RoadAhead.Path best = null;
        int bestCount = 0;
        for (RoadPoint start : cameras) {
            for (int course = 0; course < 360; course += 90) {
                RoadGraph.Snap snap = graph.snap(start.getLatitude(), start.getLongitude(), course, true, -1, 40);
                if (snap == null) {
                    continue;
                }
                RoadAhead.Path path = RoadAhead.walk(graph, snap, 15_000);
                int count = 0;
                for (RoadPoint camera : cameras) {
                    RoadAhead.Projection p = path.project(camera.getLatitude(), camera.getLongitude());
                    if (p != null && p.lateral() < 40 && p.along() > 1500) {
                        count++;
                    }
                }
                if (count > bestCount) {
                    bestCount = count;
                    best = path;
                }
            }
        }
        assertTrue(best != null && bestCount >= 5, "cameras on the best path: " + bestCount);
        RoadAhead.Path path = best;
        List<Double> spots = new ArrayList<>();
        for (RoadPoint camera : cameras) {
            RoadAhead.Projection p = path.project(camera.getLatitude(), camera.getLongitude());
            if (p != null && p.lateral() < 40) {
                spots.add(p.along());
            }
        }
        spots.sort(Double::compare);

        RoadTestKit.FakeStore store = new RoadTestKit.FakeStore();
        store.points(cameras);
        RoadTestKit.FakeVoice voice = new RoadTestKit.FakeVoice();
        RoadTestKit.TestClock clock = new RoadTestKit.TestClock();
        RoadAlertEngine engine = new RoadAlertEngine(store, new RoadTestKit.FakeTraffic(),
                new RoadTestKit.FakeTrips(), voice, null, graph, cities, rules, clock);

        // the car drives the whole path at 45 km/h, a report every 10 s
        double speed = 45;
        long time = RoadTestKit.T0;
        Map<Long, Double> along = new HashMap<>();
        for (double s = 0; s < path.length() - 50; s += speed / 3.6 * 10) {
            double[] point = path.pointAt(s);
            double[] next = path.pointAt(Math.min(path.length(), s + 20));
            double course = RoadGraph.bearing(point[0], point[1], next[0], next[1]);
            voice.now = time;
            clock.millis = time;
            along.put(time, s);
            engine.process(new RoadAlertEngine.Fix(1, point[0], point[1], speed, course, time, null, null, false,
                    false));
            time += 10_000;
        }
        StringBuilder log = new StringBuilder();
        for (RoadTestKit.Sent sent : voice.sent) {
            log.append(sent.feature().key()).append(" @").append(Math.round(along.get(sent.time())))
                    .append(" m: ").append(sent.texts().get("en")).append('\n');
        }
        System.out.println("cameras on path at " + spots + "\n" + log);
        List<RoadTestKit.Sent> camera = voice.of(RoadFeature.CAMERA);
        assertTrue(camera.size() >= 2 && camera.size() <= 4, log.toString());
        assertTrue(voice.sent.size() <= 8, log.toString());
        for (RoadTestKit.Sent sent : camera) {
            if (sent.texts().get("en").contains("cameras in the next")) {
                continue;
            }
            double s = along.get(sent.time());
            double ahead = spots.stream().filter(x -> x > s).findFirst().orElse(-1.0);
            double seconds = (ahead - s) / (speed / 3.6);
            assertTrue(seconds >= 20 && seconds <= 60, "camera alert " + seconds + " s before\n" + log);
        }
    }
}
