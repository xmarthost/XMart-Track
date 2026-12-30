package org.traccar.road;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.traccar.model.User;

import java.io.InputStream;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

public class RoadDataTest {

    private static InputStream resource(String name) {
        return RoadDataTest.class.getClassLoader().getResourceAsStream("road-test/" + name);
    }

    @Test
    public void testGraphLoadSnapAndAhead() throws Exception {
        RoadGraph graph;
        try (InputStream input = resource("roads.json")) {
            graph = RoadGraph.load(input);
        }
        assertEquals(2, graph.wayCount());
        assertEquals(4, graph.nodeCount());
        assertEquals("Canal Road", graph.way(0).label());
        assertEquals(50, graph.way(1).maxspeed());
        // driving east on Canal Road, 10 m north of it
        RoadGraph.Snap snap = graph.snap(31.45009, 74.302, 90, true, -1, 40);
        assertNotNull(snap);
        assertEquals(0, snap.way());
        assertEquals(1, snap.direction());
        // driving west: same road, other direction
        RoadGraph.Snap west = graph.snap(31.45009, 74.302, 270, true, -1, 40);
        assertEquals(-1, west.direction());
        // too far from any road
        assertNull(graph.snap(31.47, 74.302, 90, true, -1, 40));
        RoadAhead.Path path = RoadAhead.walk(graph, snap, 5000);
        assertTrue(path.length() > 1500);
        assertEquals(101, path.pieces().get(0).wayId());
        RoadAhead.Projection p = path.project(31.45, 74.315);
        assertNotNull(p);
        assertTrue(p.lateral() < 1);
        RoadAhead.Projection behind = path.project(31.45, 74.30); // behind the car: never close to the path ahead
        assertTrue(behind == null || behind.lateral() > RoadIndex.CORRIDOR);
    }

    @Test
    public void testLimits() throws Exception {
        RoadCities cities;
        try (InputStream input = resource("cities.json")) {
            cities = RoadCities.load(input);
        }
        assertEquals("Lahore", cities.at(31.45, 74.30).name());
        assertEquals("لاہور", cities.at(31.45, 74.30).urdu());
        assertNull(cities.at(33.7, 73.0));
        List<RoadLimitRule> rules;
        try (InputStream input = resource("speed-limits.json")) {
            rules = new ObjectMapper().readValue(input, new TypeReference<List<RoadLimitRule>>() { });
        }
        RoadSettings settings = new RoadSettings();
        settings.setDefaults(Map.of("tertiary", new int[] {40, 30}));
        RoadLimits limits = new RoadLimits(() -> rules, () -> settings, cities);
        RoadGraph.Way canal = new RoadGraph.Way(1, "Lahore Canal Bank Road", null, null, "primary", 0, 70, null);
        RoadGraph.Way jail = new RoadGraph.Way(2, "Jail Road", null, null, "secondary", 0, 50, null);
        RoadGraph.Way lane = new RoadGraph.Way(3, "Lane 4", null, null, "tertiary", 0, 0, null);
        RoadGraph.Way m2 = new RoadGraph.Way(4, "Motorway", null, "M-2;N-5", "motorway", 1, 120, null);
        assertEquals(60, limits.at(canal, 31.45, 74.30, false).kmh()); // the table wins over OSM 70
        assertEquals(40, limits.at(canal, 31.45, 74.30, true).kmh());
        assertEquals(70, limits.at(jail, 31.45, 74.30, false).kmh()); // city default by road type
        assertEquals(50, limits.at(jail, 33.7, 73.0, false).kmh());   // outside Lahore: OSM maxspeed
        assertEquals(40, limits.at(lane, 33.7, 73.0, false).kmh());   // admin default by road type
        assertEquals(30, limits.at(lane, 33.7, 73.0, true).kmh());
        assertEquals(0, limits.at(null, 33.7, 73.0, false).kmh());
        assertTrue(limits.at(m2, 32.5, 73.5, false).motorway());
        assertFalse(limits.at(jail, 31.45, 74.30, false).motorway());
    }

    @Test
    public void testPrefsAndQuietHours() {
        User user = new User();
        user.set(RoadVoice.KEY_OFF, "camera, harsh");
        user.set(RoadVoice.KEY_CAMERA, "every");
        user.set(RoadVoice.KEY_FIRST, "9");
        user.set(RoadVoice.KEY_LEAD, "60");
        RoadVoice.Prefs prefs = RoadVoice.prefs(user, Set.of("night"));
        assertEquals("every", prefs.camera());
        assertEquals(5, prefs.first());
        assertEquals(60, prefs.lead());
        assertFalse(prefs.on(RoadFeature.CAMERA));
        assertFalse(prefs.on(RoadFeature.NIGHT));
        assertTrue(prefs.on(RoadFeature.CAMERA_SPEED));
        RoadVoice.Prefs plain = RoadVoice.prefs(new User(), Set.of());
        assertEquals("smart", plain.camera());
        for (RoadFeature feature : RoadFeature.values()) {
            // removed alerts never speak; night only when the account switched it on; the rest on by default
            assertEquals(feature.use() == RoadFeature.Use.ON, plain.on(feature), feature.key());
        }
        User nightOwner = new User();
        nightOwner.set(RoadVoice.KEY_ON, "night,toll");
        nightOwner.set(RoadVoice.KEY_OFF, "night");
        RoadVoice.Prefs withNight = RoadVoice.prefs(nightOwner, Set.of());
        assertTrue(withNight.on(RoadFeature.NIGHT));
        assertFalse(withNight.on(RoadFeature.TOLL));
        assertFalse(RoadVoice.prefs(nightOwner, Set.of("night")).on(RoadFeature.NIGHT));
        assertTrue(RoadVoice.userOff(new User(), RoadFeature.DAILY_SUMMARY));
        assertFalse(RoadVoice.userOff(new User(), RoadFeature.POLICE));
        ZonedDateTime night = ZonedDateTime.of(2026, 12, 28, 23, 0, 0, 0, RoadVoice.ZONE);
        ZonedDateTime noon = night.withHour(12);
        assertTrue(RoadVoice.quiet("22-06", night));
        assertFalse(RoadVoice.quiet("22-06", noon));
        assertTrue(RoadVoice.quiet("9-17", noon));
        assertFalse(RoadVoice.quiet("", night));
    }

    @Test
    public void testTextsForEveryFeature() {
        for (RoadFeature feature : RoadFeature.values()) {
            Map<String, String> texts = RoadTexts.sample(feature, "LEA-19-961");
            for (String language : List.of("ur", "hi", "en")) {
                assertNotNull(texts.get(language), feature + " " + language);
                assertFalse(texts.get(language).isBlank());
            }
        }
        assertEquals("آگے سیف سٹی کیمرہ ہے، 40 سیکنڈ میں۔ سِیٹ بیلٹ لگا لیں۔",
                RoadTexts.camera(40, true, false).get("ur"));
    }

    @Test
    public void testEveryRoadAlertHasAShortForm() {
        for (RoadFeature feature : RoadFeature.values()) {
            Map<String, String> texts = RoadTexts.sample(feature, "LEA-4521");
            for (String language : new String[] {"ur", "hi", "en"}) {
                String brief = texts.get(language + ".short");
                assertNotNull(brief, feature + " " + language);
                assertTrue(brief.length() < texts.get(language).length(), feature + " " + language);
            }
        }
        assertEquals("آگے کیمرہ۔", RoadTexts.camera(40, false, false).get("ur.short"));
        assertEquals("Camera! Speed 85, limit 60.", RoadTexts.cameraSpeed(40, 87, 60).get("en.short"));
        assertEquals("سِیٹ بیلٹ لگا لیں۔", RoadTexts.seatBelt().get("ur.short"));
        // rush + route in one message: both short
        var joined = RoadTexts.join(RoadTexts.rush(3, "Jail Road", 12, false), RoadTexts.route(true, "Mall Road", 8));
        assertEquals("Traffic ahead, 12 extra minutes. Turn left, 8 minutes faster.", joined.get("en.short"));
    }

}
