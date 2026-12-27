package org.traccar.road;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CompletableFuture;

/** fakes and a small straight-road world for the road alert tests (x metres east, y metres north) */
final class RoadTestKit {

    static final double LAT0 = 31.45;
    static final double LON0 = 74.30;
    static final double M_LAT = 111_195.0;
    static final double M_LON = 111_195.0 * Math.cos(Math.toRadians(LAT0));
    /** 2026-12-28 10:00 Asia/Karachi (a Monday) */
    static final long T0 = 1_798_434_000_000L;

    private RoadTestKit() {
    }

    static double lat(double y) {
        return LAT0 + y / M_LAT;
    }

    static double lon(double x) {
        return LON0 + x / M_LON;
    }

    static double x(double lon) {
        return (lon - LON0) * M_LON;
    }

    static Path temp() {
        try {
            return Files.createTempDirectory("road-test");
        } catch (IOException e) {
            throw new RuntimeException(e);
        }
    }

    static final class FakeStore extends RoadStore {
        private List<RoadPoint> points = new ArrayList<>();
        private List<RoadLimitRule> limits = List.of();
        private final RoadSettings settings = new RoadSettings();
        private long revision = 1;

        FakeStore() {
            super(temp(), new RoadStoreBundled() {
                @Override
                public List<String> cameraFiles() {
                    return List.of();
                }

                @Override
                public InputStream open(String name) {
                    return null;
                }
            }, () -> T0);
        }

        void points(List<RoadPoint> value) {
            points = value;
            revision++;
        }

        void limits(List<RoadLimitRule> value) {
            limits = value;
        }

        @Override
        public List<RoadPoint> points() {
            return points;
        }

        @Override
        public long revision() {
            return revision;
        }

        @Override
        public List<RoadLimitRule> limits() {
            return limits;
        }

        @Override
        public RoadSettings settings() {
            return settings;
        }
    }

    static final class FakeTraffic extends RoadTraffic {
        protected final Map<Long, Double> current = new HashMap<>();
        protected final Map<Long, Double> free = new HashMap<>();
        protected int observed;

        FakeTraffic() {
            super(temp(), RoadSettings::new, url -> CompletableFuture.failedFuture(new IOException("offline")),
                    () -> T0);
        }

        @Override
        public void observe(long deviceId, long wayId, int direction, double speedKmh, long time) {
            observed++;
        }

        @Override
        public double currentSpeed(long wayId, int direction, double lat, double lon) {
            return current.getOrDefault(wayId, -1.0);
        }

        @Override
        public double fleetSpeed(long wayId, int direction) {
            return -1;
        }

        @Override
        public double freeSpeed(long wayId, int direction) {
            return free.getOrDefault(wayId, -1.0);
        }
    }

    static final class FakeTrips extends RoadTrips {
        protected Destination destination;
        protected int ended;

        FakeTrips() {
            super(temp());
        }

        @Override
        public void tripEnded(long deviceId, double latitude, double longitude, long startTime, long endTime) {
            ended++;
        }

        @Override
        public Destination usualDestination(long deviceId, double latitude, double longitude, long time) {
            return destination;
        }
    }

    record Sent(long time, RoadFeature feature, Map<String, String> texts, String mapsUrl) {
    }

    static final class FakeVoice extends RoadVoice {
        protected final List<Sent> sent = new ArrayList<>();
        protected long now;
        protected Prefs prefs = Prefs.DEFAULT;

        @Override
        public List<Group> groups(long deviceId) {
            return List.of(new Group(prefs, Set.of(1L)));
        }

        @Override
        public int send(long deviceId, RoadFeature feature, Map<String, String> texts, String mapsUrl,
                Collection<Long> userIds) {
            sent.add(new Sent(now, feature, texts, mapsUrl));
            return 1;
        }

        List<Sent> of(RoadFeature feature) {
            return sent.stream().filter(s -> s.feature() == feature).toList();
        }
    }

    /** a mutable clock (driver mode) */
    static final class TestClock extends Clock {
        protected long millis = T0;

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return Instant.ofEpochMilli(millis);
        }
    }

    /** graph builder in metres */
    static final class Builder {
        private final List<double[]> nodes = new ArrayList<>();
        private final List<RoadGraph.Way> ways = new ArrayList<>();

        int node(double x, double y) {
            nodes.add(new double[] {lat(y), lon(x)});
            return nodes.size() - 1;
        }

        /** a straight way from x1 to x2 at y with a node every step metres */
        int[] line(double x1, double x2, double y, double step) {
            int count = (int) Math.round(Math.abs(x2 - x1) / step);
            int[] result = new int[count + 1];
            for (int i = 0; i <= count; i++) {
                result[i] = node(x1 + (x2 - x1) * i / count, y);
            }
            return result;
        }

        Builder way(long id, String name, String ref, String highway, int oneway, int maxspeed, int... nodeList) {
            ways.add(new RoadGraph.Way(id, name, null, ref, highway, oneway, maxspeed, nodeList));
            return this;
        }

        RoadGraph build() {
            double[] lats = new double[nodes.size()];
            double[] lons = new double[nodes.size()];
            for (int i = 0; i < nodes.size(); i++) {
                lats[i] = nodes.get(i)[0];
                lons[i] = nodes.get(i)[1];
            }
            return new RoadGraph(lats, lons, ways);
        }
    }

    /** eastbound carriageway (y = 0) and westbound one (y = 20) of a 60 km road */
    static RoadGraph canal(String name, String ref, String highway, int maxspeed) {
        Builder b = new Builder();
        b.way(1, name, ref, highway, 1, maxspeed, b.line(-1000, 60_000, 0, 500));
        b.way(2, name, ref, highway, 1, maxspeed, b.line(60_000, -1000, 20, 500));
        return b.build();
    }

    static RoadPoint point(String id, String type, double x, double y, double heading, int limit) {
        RoadPoint point = new RoadPoint();
        point.setId(id);
        point.setType(type);
        point.setLatitude(lat(y));
        point.setLongitude(lon(x));
        point.setHeading(heading);
        point.setLimit(limit);
        return point;
    }

    static RoadPoint camera(String id, double x) {
        return point(id, RoadPoint.CAMERA, x, -6, 90, 0);
    }

    static RoadCities.City city(String name, double x1, double x2) {
        return new RoadCities.City(name, name, new double[] {lat(-500), lat(-500), lat(500), lat(500)},
                new double[] {lon(x1), lon(x2), lon(x2), lon(x1)});
    }

    /** the world: engine with fakes */
    static final class World {
        protected final FakeStore store = new FakeStore();
        protected final FakeTraffic traffic = new FakeTraffic();
        protected final FakeTrips trips = new FakeTrips();
        protected final FakeVoice voice = new FakeVoice();
        protected final TestClock clock = new TestClock();
        protected final RoadAlertEngine engine;
        /** time -> x of the car */
        protected final Map<Long, Double> track = new HashMap<>();
        protected long time = T0;
        protected double x;

        World(RoadGraph graph, List<RoadCities.City> cities, List<RoadLimitRule> limits) {
            engine = new RoadAlertEngine(store, traffic, trips, voice, null, graph,
                    new RoadCities(cities != null ? cities : List.of()), limits, clock);
        }

        void at(double positionX, double speed, double course) {
            x = positionX;
            voice.now = time;
            track.put(time, x);
            engine.process(new RoadAlertEngine.Fix(1, lat(0), lon(x), speed, course, time, null, null, false,
                    false));
        }

        /** drives east at this speed for seconds, a report every gap seconds */
        void drive(double speed, double seconds, double gapSeconds) {
            double steps = Math.round(seconds / gapSeconds);
            for (int i = 0; i < steps; i++) {
                time += (long) (gapSeconds * 1000);
                x += speed / 3.6 * gapSeconds;
                at(x, speed, 90);
            }
        }
    }
}
