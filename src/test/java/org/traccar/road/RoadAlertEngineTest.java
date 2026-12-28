package org.traccar.road;

import org.junit.jupiter.api.Test;
import org.traccar.road.RoadTestKit.Sent;
import org.traccar.road.RoadTestKit.World;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

public class RoadAlertEngineTest {

    private static World canal() {
        return new World(RoadTestKit.canal("Canal Road", null, "primary", 0), null, List.of());
    }

    private static List<RoadPoint> cameras(double... xs) {
        List<RoadPoint> result = new ArrayList<>();
        for (int i = 0; i < xs.length; i++) {
            result.add(RoadTestKit.camera("c" + i, xs[i]));
        }
        return result;
    }

    /** seconds between the message and the car reaching x (at this speed) */
    private static double before(World world, Sent sent, double x, double speed) {
        return (x - world.track.get(sent.time())) / (speed / 3.6);
    }

    @Test
    public void testTimingTenSecondReports() {
        World world = canal();
        world.voice.prefs = new RoadVoice.Prefs("smart", 3, 30, Set.of());
        double camera = 175 * 60 / 3.6;
        world.store.points(cameras(camera));
        world.at(0, 60, 90);
        world.drive(60, 200, 10);
        List<Sent> alerts = world.voice.of(RoadFeature.CAMERA);
        assertEquals(1, alerts.size());
        double t = before(world, alerts.get(0), camera, 60);
        assertEquals(35, t, 0.5); // the last report still 30 s or more before the camera
        assertTrue(alerts.get(0).texts().get("en").contains("35 seconds"));
    }

    @Test
    public void testTimingThirtySecondReportsComeEarlier() {
        World world = canal();
        world.voice.prefs = new RoadVoice.Prefs("smart", 3, 30, Set.of());
        double camera = 175 * 60 / 3.6;
        world.store.points(cameras(camera));
        world.at(0, 60, 90);
        world.drive(60, 200, 30);
        List<Sent> alerts = world.voice.of(RoadFeature.CAMERA);
        assertEquals(1, alerts.size());
        assertEquals(55, before(world, alerts.get(0), camera, 60), 0.5);
    }

    @Test
    public void testNeverUnderTwentySeconds() {
        World world = canal();
        world.store.points(cameras(300)); // 18 s at 60 km/h when the car appears
        world.at(0, 60, 90);
        world.drive(60, 30, 10);
        assertTrue(world.voice.of(RoadFeature.CAMERA).isEmpty());
    }

    @Test
    public void testCameraToldAgainAfterUTurn() {
        World world = canal();
        world.voice.prefs = new RoadVoice.Prefs("smart", 3, 45, Set.of());
        // one camera for both sides of the road (no direction), as the owner added in Lahore
        world.store.points(List.of(RoadTestKit.point("both", RoadPoint.CAMERA, 2000, 10, -1, 0)));
        world.at(0, 50, 90);
        world.drive(50, 3000 / (50 / 3.6), 10); // east, past the camera
        assertEquals(1, world.voice.of(RoadFeature.CAMERA).size());
        // U-turn a few minutes later: back west past the same camera (the other side of the road)
        for (int i = 0; i < 3000 / (50 / 3.6) / 10; i++) {
            world.time += 10_000;
            world.at(world.x - 50 / 3.6 * 10, 50, 270);
        }
        assertEquals(2, world.voice.of(RoadFeature.CAMERA).size());
        assertTrue(RoadAlertEngine.opposite(90, 270));
        assertFalse(RoadAlertEngine.opposite(90, 100));
        assertFalse(RoadAlertEngine.opposite(-1, 270));
    }

    @Test
    public void testBudget() {
        World world = canal();
        // limit 60 at the cameras, the car drives 50
        List<RoadPoint> points = new ArrayList<>();
        for (int i = 0; i < 8; i++) {
            RoadPoint camera = RoadTestKit.camera("c" + i, 2000 + i * 2000);
            camera.setLimit(60);
            points.add(camera);
        }
        world.store.points(points);
        world.at(0, 50, 90);
        world.drive(50, 6 * 2000 / (50 / 3.6), 10);
        List<Sent> alerts = world.voice.of(RoadFeature.CAMERA);
        assertEquals(3, alerts.size());
        assertTrue(alerts.get(2).texts().get("en").contains("only tell you important"));
        assertFalse(alerts.get(1).texts().get("en").contains("only tell you important"));
        // over speed near the next camera: always told
        world.drive(80, 3 * 2000 / (80 / 3.6), 10);
        List<Sent> speed = world.voice.of(RoadFeature.CAMERA_SPEED);
        assertFalse(speed.isEmpty());
        assertTrue(speed.get(0).texts().get("en").contains("Your speed is 80, the limit here is 60"));
        assertEquals(3, world.voice.of(RoadFeature.CAMERA).size());
    }

    @Test
    public void testNewCityResetsBudget() {
        World world = new World(RoadTestKit.canal("Canal Road", null, "primary", 0),
                List.of(RoadTestKit.city("Lahore", -2000, 10_000), RoadTestKit.city("Islamabad", 20_000, 61_000)),
                List.of());
        world.store.points(cameras(1000, 2000, 3000, 4000, 22_000, 23_000));
        world.at(0, 60, 90);
        world.drive(60, 5000 / (60 / 3.6), 10);
        assertEquals(3, world.voice.of(RoadFeature.CAMERA).size());
        world.drive(60, 19_000 / (60 / 3.6), 10);
        List<Sent> welcome = world.voice.of(RoadFeature.NEW_CITY);
        assertEquals(1, welcome.size());
        assertTrue(welcome.get(0).texts().get("en").startsWith("Welcome to Islamabad"));
        assertEquals(5, world.voice.of(RoadFeature.CAMERA).size());
    }

    @Test
    public void testThirtyMinutesWithoutCameraAlert() {
        World world = canal();
        world.store.points(cameras(1000, 2000, 3000, 4000, 36_000));
        world.at(0, 60, 90);
        world.drive(60, 5000 / (60 / 3.6), 10);
        assertEquals(3, world.voice.of(RoadFeature.CAMERA).size());
        world.drive(60, 32_000 / (60 / 3.6), 10);
        assertEquals(4, world.voice.of(RoadFeature.CAMERA).size());
    }

    @Test
    public void testImportantCameraAlwaysTold() {
        World world = canal();
        List<RoadPoint> points = cameras(1000, 2000, 3000, 4000, 5000);
        points.get(4).setImportant(true);
        world.store.points(points);
        world.at(0, 60, 90);
        world.drive(60, 5500 / (60 / 3.6), 10);
        assertEquals(4, world.voice.of(RoadFeature.CAMERA).size());
    }

    @Test
    public void testOppositeCarriagewayIgnored() {
        World world = canal();
        world.voice.prefs = new RoadVoice.Prefs("every", 3, 45, Set.of());
        // on the westbound carriageway, facing west
        world.store.points(List.of(RoadTestKit.point("w", RoadPoint.CAMERA, 2000, 26, 270, 0)));
        world.at(0, 60, 90);
        world.drive(60, 150, 10);
        assertTrue(world.voice.of(RoadFeature.CAMERA).isEmpty());
        world.store.points(List.of(RoadTestKit.point("e", RoadPoint.CAMERA, 5000, -6, 90, 0)));
        world.drive(60, 150, 10);
        assertEquals(1, world.voice.of(RoadFeature.CAMERA).size());
    }

    @Test
    public void testSpotMerging() {
        World world = canal();
        world.voice.prefs = new RoadVoice.Prefs("every", 3, 45, Set.of());
        world.store.points(cameras(2000, 2150, 2280, 3500));
        world.at(0, 60, 90);
        world.drive(60, 4000 / (60 / 3.6), 10);
        assertEquals(2, world.voice.of(RoadFeature.CAMERA).size());
    }

    @Test
    public void testRepeatBlock() {
        World world = canal();
        world.voice.prefs = new RoadVoice.Prefs("every", 3, 45, Set.of());
        world.store.points(cameras(2000));
        world.at(0, 60, 90);
        world.drive(60, 150, 10);
        assertEquals(1, world.voice.of(RoadFeature.CAMERA).size());
        // round the block: back at the start 5 minutes later
        world.time += 5 * 60_000;
        world.at(0, 60, 90);
        world.drive(60, 150, 10);
        assertEquals(1, world.voice.of(RoadFeature.CAMERA).size());
        // 20 minutes later: told again
        world.time += 20 * 60_000;
        world.at(0, 60, 90);
        world.drive(60, 150, 10);
        assertEquals(2, world.voice.of(RoadFeature.CAMERA).size());
    }

    @Test
    public void testPoliceTwoMinutes() {
        World world = canal();
        RoadPoint police = RoadTestKit.point("p", RoadPoint.POLICE, 5000, -6, 90, 0);
        police.setAdded(RoadTestKit.T0 - 40 * 60_000);
        world.store.points(List.of(police));
        world.at(0, 60, 90);
        world.drive(60, 300, 10);
        List<Sent> alerts = world.voice.of(RoadFeature.POLICE);
        assertEquals(1, alerts.size());
        double t = before(world, alerts.get(0), 5000, 60);
        assertTrue(t >= 90 && t <= 150, "at " + t);
        assertTrue(alerts.get(0).texts().get("en").contains("minutes ago"));
    }

    @Test
    public void testMotorwayOverSpeed() {
        RoadLimitRule m2 = new RoadLimitRule();
        m2.setRefs(List.of("M-2"));
        m2.setCar(120);
        m2.setHeavy(110);
        World world = new World(RoadTestKit.canal("Lahore-Islamabad Motorway", "M-2", "motorway", 0), null,
                List.of(m2));
        world.at(0, 134, 90);
        world.drive(134, 60, 10);
        List<Sent> alerts = world.voice.of(RoadFeature.MOTORWAY);
        assertEquals(1, alerts.size());
        assertTrue(alerts.get(0).texts().get("en").contains("limit is 120, you are at 135"));
        world.drive(134, 120, 10); // not again within 3 minutes
        assertEquals(1, world.voice.of(RoadFeature.MOTORWAY).size());
        world.drive(134, 90, 10);
        assertEquals(2, world.voice.of(RoadFeature.MOTORWAY).size());
        assertTrue(world.voice.of(RoadFeature.ROAD_LIMIT).isEmpty());
    }

    @Test
    public void testJamAndRoute() {
        RoadTestKit.Builder b = new RoadTestKit.Builder();
        int n0 = b.node(0, 0);
        int n1 = b.node(1000, 0);
        int n2 = b.node(2000, 0);
        int n3 = b.node(3000, 0);
        int n4 = b.node(4000, 0);
        int n5 = b.node(4000, 1000);
        int n6 = b.node(1000, 1200);
        int n7 = b.node(4000, 1200);
        b.way(11, "Ferozepur Road", null, "primary", 0, 0, n0, n1);
        b.way(12, "Ferozepur Road", null, "primary", 0, 0, n1, n2, n3, n4);
        b.way(13, "Link Road", null, "tertiary", 0, 0, n4, n5);
        b.way(14, "Jail Road", null, "secondary", 0, 0, n1, n6, n7, n5);
        World world = new World(b.build(), null, List.of());
        world.traffic.current.put(12L, 5.0);
        world.traffic.free.put(11L, 50.0);
        world.traffic.free.put(12L, 50.0);
        world.trips.destination = new RoadTrips.Destination(RoadTestKit.lat(1000), RoadTestKit.lon(4000), "Office",
                0.8);
        world.at(200, 40, 90);
        List<Sent> route = world.voice.of(RoadFeature.ROUTE);
        assertEquals(1, route.size());
        String en = route.get(0).texts().get("en");
        assertTrue(en.contains("Heavy traffic"), en);
        assertTrue(en.contains("turn left onto Jail Road"), en);
        assertTrue(route.get(0).mapsUrl().startsWith("https://www.google.com/maps/dir/?api=1&destination="));
        assertNotNull(route.get(0).texts().get("title"));
        assertTrue(world.traffic.observed > 0);
        // the same jam is not told again within 10 minutes
        world.drive(40, 200, 10);
        assertEquals(1, world.voice.of(RoadFeature.ROUTE).size());
    }

    @Test
    public void testRushWithoutDestination() {
        World world = canal();
        world.traffic.current.put(1L, 8.0);
        world.traffic.free.put(1L, 60.0);
        world.at(0, 40, 90);
        List<Sent> rush = world.voice.of(RoadFeature.RUSH);
        assertEquals(1, rush.size());
        assertTrue(rush.get(0).texts().get("en").contains("take another road"));
    }

    @Test
    public void testSeatBeltOnceAndHarshBraking() {
        World world = canal();
        world.at(0, 60, 90);
        world.drive(60, 60, 10);
        assertEquals(1, world.voice.of(RoadFeature.SEAT_BELT).size());
        world.time += 1000;
        world.at(world.x + 10, 40, 90);
        assertEquals(1, world.voice.of(RoadFeature.HARSH).size());
        assertTrue(world.voice.of(RoadFeature.HARSH).get(0).texts().get("en").contains("braking"));
    }

    @Test
    public void testDriverModeIgnoresTracker() {
        World world = canal();
        world.voice.prefs = new RoadVoice.Prefs("every", 3, 45, Set.of());
        world.store.points(cameras(2000));
        world.engine.process(new RoadAlertEngine.Fix(1, RoadTestKit.lat(0), RoadTestKit.lon(1200), 60, 90,
                world.time, null, null, true, false));
        assertEquals(1, world.voice.of(RoadFeature.CAMERA).size() + world.voice.of(RoadFeature.SEAT_BELT).size());
        world.time += 2000;
        world.clock.millis += 2000;
        long before = world.engine.state(1).lastTime;
        world.at(1500, 60, 90); // tracker position while the phone is fresh: ignored
        assertEquals(before, world.engine.state(1).lastTime);
        world.clock.millis += 20_000;
        world.time += 20_000;
        world.at(1500, 60, 90);
        assertEquals(world.time, world.engine.state(1).lastTime);
    }

    @Test
    public void testTripReplayBahriaToMallRoad() {
        // about 25 km, 15 camera spots, limit 60; the car drives 50 and once 74 near a camera
        World world = canal();
        List<RoadPoint> points = new ArrayList<>();
        double[] spots = new double[15];
        for (int i = 0; i < 15; i++) {
            spots[i] = 1500 + i * 1600;
            RoadPoint camera = RoadTestKit.camera("lhr-" + i, spots[i]);
            camera.setLimit(60);
            points.add(camera);
        }
        world.store.points(points);
        world.at(0, 50, 90);
        while (world.x < 26_000) {
            double speed = world.x > spots[8] - 1200 && world.x < spots[8] + 100 ? 74 : 50;
            world.drive(speed, 10, 10);
        }
        int messages = world.voice.sent.size();
        assertTrue(messages >= 5 && messages <= 7, "messages " + messages + ": " + world.voice.sent);
        List<Sent> alerts = world.voice.of(RoadFeature.CAMERA);
        assertEquals(3, alerts.size());
        for (Sent alert : alerts) {
            double x = world.track.get(alert.time());
            double next = 0;
            for (double spot : spots) {
                if (spot > x) {
                    next = spot;
                    break;
                }
            }
            double t = (next - x) / (50 / 3.6);
            assertTrue(t >= 30 && t <= 45 + 10, "camera alert " + t + " s before");
        }
        assertFalse(world.voice.of(RoadFeature.CAMERA_SPEED).isEmpty());
        assertEquals(1, world.voice.of(RoadFeature.SEAT_BELT).size());
    }

    @Test
    public void testCameraSummaryWhenBusy() {
        World world = canal();
        world.store.points(cameras(1000, 2000, 3000, 4000, 4600, 5200, 5800, 6400, 7000, 7600));
        world.at(0, 60, 90);
        world.drive(60, 4000 / (60 / 3.6), 10);
        List<Sent> camera = world.voice.of(RoadFeature.CAMERA);
        assertTrue(camera.stream().anyMatch(s -> s.texts().get("en").contains("cameras in the next")), "" + camera);
    }

    @Test
    public void testSchoolBreakerAndRailway() {
        World world = canal();
        world.store.points(List.of(
                RoadTestKit.point("b", RoadPoint.BREAKER, 2000, -6, -1, 0),
                RoadTestKit.point("s", RoadPoint.SCHOOL, 4000, -6, -1, 0),
                RoadTestKit.point("r", RoadPoint.RAILWAY, 6000, -6, -1, 0)));
        world.at(0, 40, 90);
        world.drive(40, 7000 / (40 / 3.6), 10);
        assertEquals(1, world.voice.of(RoadFeature.BREAKER).size());
        assertEquals(1, world.voice.of(RoadFeature.SCHOOL).size()); // Monday 10:00 Karachi
        assertEquals(1, world.voice.of(RoadFeature.RAILWAY).size());
    }

    @Test
    public void testClosureBroadcast() {
        World world = canal();
        RoadPoint closure = RoadTestKit.point("adm-1", RoadPoint.CLOSURE, 4000, 0, -1, 0);
        closure.setRadius(300);
        closure.setMessage("Faizabad par rasta band hai.");
        world.store.points(List.of(closure));
        world.at(0, 60, 90);
        world.drive(60, 120, 10);
        List<Sent> sent = world.voice.of(RoadFeature.CLOSURE);
        assertEquals(1, sent.size());
        assertTrue(sent.get(0).texts().get("en").contains("Faizabad"));
    }

    @Test
    public void testLongDrive() {
        World world = canal();
        world.at(-900, 25, 90);
        world.drive(25, 2.1 * 3600, 10);
        assertEquals(1, world.voice.of(RoadFeature.LONG_DRIVE).size());
    }

    @Test
    public void testTripEnd() {
        World world = canal();
        world.at(0, 40, 90);
        world.drive(40, 300, 10);
        world.time += 60_000;
        world.at(world.x, 0, 90);
        world.time += 11 * 60_000;
        world.at(world.x, 0, 90);
        assertEquals(1, world.trips.ended);
    }

    @Test
    public void testStraightLineWithoutMap() {
        World world = new World(null, null, List.of());
        world.voice.prefs = new RoadVoice.Prefs("every", 3, 45, Set.of());
        world.store.points(List.of(RoadTestKit.camera("a", 2000),
                RoadTestKit.point("side", RoadPoint.CAMERA, 1500, 300, -1, 0)));
        world.at(0, 60, 90);
        world.drive(60, 150, 10);
        assertEquals(1, world.voice.of(RoadFeature.CAMERA).size());
    }
}
