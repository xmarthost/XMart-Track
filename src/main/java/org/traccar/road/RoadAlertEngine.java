/*
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
package org.traccar.road;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.traccar.model.Device;
import org.traccar.model.Position;
import org.traccar.session.cache.CacheManager;

import jakarta.annotation.Nullable;
import jakarta.inject.Inject;
import jakarta.inject.Singleton;
import java.io.BufferedInputStream;
import java.io.InputStream;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalTime;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.zip.GZIPInputStream;

/**
 * OWNED BY the server-engine agent. Decides the road alerts for each position (rules in
 * docs/PLAN-AI-VOICE-ROAD-ALERTS.md sections 2, 2A, 2B, 3, 5) and sends them with RoadVoice.
 * <p>
 * Per position: snap to the road map, walk the road ahead (6 km), find the points on it, the speed limit, the
 * traffic; then for each group of the vehicle's accounts with the same settings pick at most one message (priority
 * over-speed at camera &gt; closure &gt; rush / route &gt; camera &gt; others, one message per 15 s).
 */
@Singleton
public class RoadAlertEngine {

    private static final Logger LOGGER = LoggerFactory.getLogger(RoadAlertEngine.class);

    static final double MOVING = 5;                 // km/h
    static final double PATH_METERS = 6000;
    static final double SNAP_DISTANCE = 40;
    static final long VOICE_GAP = 15_000;
    static final long PHONE_FRESH = 10_000;
    static final long STOP = 10 * 60_000;
    static final long REPEAT = 15 * 60_000;
    static final long CAMERA_QUIET = 30 * 60_000;
    static final long ROAD_LIMIT_REPEAT = 3 * 60_000;
    static final long OVER_FOR = 15_000;
    static final long RUSH_EVERY = 2 * 60_000;
    static final long JAM_REPEAT = 10 * 60_000;
    static final long HARSH_REPEAT = 5 * 60_000;
    static final long AREA_REPEAT = 30 * 60_000;
    static final long LONG_DRIVE = 2 * 3600_000L;
    static final long LONG_DRIVE_AGAIN = 3600_000L;
    static final long PENDING = 30_000;
    static final double CAMERA_MERGE = 300;
    static final double POINT_MERGE = 200;
    static final double SAVE_MIN = 300;             // s, route suggestion
    static final double EXTRA_MIN = 180;            // s, rush line
    static final double USUAL_MIN = 300;            // s, usual trip line
    static final int TRAFFIC_QUERIES = 60;

    static final int P_CAMERA_SPEED = 100;
    static final int P_CLOSURE = 90;
    static final int P_RUSH = 80;
    static final int P_CAMERA = 70;
    static final int P_LIMIT = 60;
    static final int P_OTHER = 50;

    private static final List<String> POINT_TYPES = List.of(RoadPoint.POLICE, RoadPoint.TOLL, RoadPoint.SLOW,
            RoadPoint.BREAKER, RoadPoint.SCHOOL, RoadPoint.HOSPITAL, RoadPoint.RAILWAY, RoadPoint.DANGER,
            RoadStore.JAM);

    /** one position for the engine (speed km/h, course degrees, time ms) */
    record Fix(long deviceId, double latitude, double longitude, double speed, double course, long time,
            Boolean ignition, String alarm, boolean phone, boolean heavy) {
    }

    private record Candidate(RoadFeature feature, int priority, Map<String, String> texts, String mapsUrl,
            Runnable onSent) {
    }

    private record Data(RoadGraph graph, RoadCities cities, List<RoadLimitRule> limits) {
    }

    /** what one position needs for the decisions of every account group */
    private static final class Ctx {
        private Fix fix;
        private long time;
        private double speedMs;
        private double gapSeconds;
        private int tolerance;
        private RoadTripState st;
        private RoadGraph graph;
        private RoadAhead.Path path;
        private List<RoadIndex.Ahead> areas = List.of();
        private List<RoadIndex.Spot> cameras = List.of();
        private final Map<String, List<RoadIndex.Spot>> spots = new LinkedHashMap<>();
        private RoadLimits.Limit limit;
        private double course = -1;       // travel direction (deg), -1 unknown
        private boolean motorway;
        private boolean fog;
    }

    private final RoadStore store;
    private final RoadTraffic traffic;
    private final RoadTrips trips;
    private final RoadVoice voice;
    private final RoadWeather weather;
    private final CacheManager cacheManager;
    private final Clock clock;
    private final RoadIndex index;
    private final boolean bundled;
    private final ExecutorService executor;
    private final AtomicBoolean loading = new AtomicBoolean();
    private final Map<Long, RoadTripState> states = new ConcurrentHashMap<>();
    private volatile Data data;
    private volatile RoadLimits limits;
    private volatile long lastWarning;

    @Inject
    public RoadAlertEngine(RoadStore store, RoadTraffic traffic, RoadTrips trips, RoadVoice voice,
            @Nullable RoadWeather weather, @Nullable CacheManager cacheManager) {
        this(store, traffic, trips, voice, weather, cacheManager, null, null, null, Clock.systemUTC(), true);
    }

    /** tests: data given here (null = none), no bundled files, everything on the calling thread */
    RoadAlertEngine(RoadStore store, RoadTraffic traffic, RoadTrips trips, RoadVoice voice, RoadWeather weather,
            RoadGraph graph, RoadCities cities, List<RoadLimitRule> bundledLimits, Clock clock) {
        this(store, traffic, trips, voice, weather, null, graph, cities, bundledLimits, clock, false);
    }

    private RoadAlertEngine(RoadStore store, RoadTraffic traffic, RoadTrips trips, RoadVoice voice,
            RoadWeather weather, CacheManager cacheManager, RoadGraph graph, RoadCities cities,
            List<RoadLimitRule> bundledLimits, Clock clock, boolean bundled) {
        this.store = store;
        this.traffic = traffic;
        this.trips = trips;
        this.voice = voice;
        this.weather = weather;
        this.cacheManager = cacheManager;
        this.clock = clock;
        this.bundled = bundled;
        this.index = new RoadIndex(this::storePoints, this::storeRevision);
        setData(new Data(graph, cities != null ? cities : RoadCities.empty(),
                bundledLimits != null ? bundledLimits : List.of()));
        if (bundled) {
            executor = new ThreadPoolExecutor(1, 1, 0, TimeUnit.MILLISECONDS, new LinkedBlockingQueue<>(20_000),
                    runnable -> {
                        Thread thread = new Thread(runnable, "road-alerts");
                        thread.setDaemon(true);
                        return thread;
                    }, new ThreadPoolExecutor.DiscardPolicy());
        } else {
            executor = null;
        }
    }

    // ---------- data ----------

    private List<RoadPoint> storePoints() {
        try {
            return store != null ? store.points() : List.of();
        } catch (RuntimeException e) {
            warn("Road points failed", e);
            return List.of();
        }
    }

    private long storeRevision() {
        try {
            return store != null ? store.revision() : 0;
        } catch (RuntimeException e) {
            return 0;
        }
    }

    private RoadSettings settings() {
        try {
            RoadSettings settings = store != null ? store.settings() : null;
            return settings != null ? settings : new RoadSettings();
        } catch (RuntimeException e) {
            return new RoadSettings();
        }
    }

    private List<RoadLimitRule> rules() {
        try {
            List<RoadLimitRule> own = store != null ? store.limits() : null;
            if (own != null && !own.isEmpty()) {
                return own;
            }
        } catch (RuntimeException e) {
            warn("Road limits failed", e);
        }
        return data.limits();
    }

    private void setData(Data value) {
        data = value;
        limits = new RoadLimits(this::rules, this::settings, value.cities());
    }

    private Data data() {
        if (bundled && loading.compareAndSet(false, true)) {
            Thread thread = new Thread(this::loadBundled, "road-data");
            thread.setDaemon(true);
            thread.start();
        }
        return data;
    }

    private InputStream resource(String name) {
        return RoadAlertEngine.class.getClassLoader().getResourceAsStream(name);
    }

    /** bundled road/cities.json, road/speed-limits.json, road/roads.json.gz; each may be missing */
    private void loadBundled() {
        RoadCities cities = RoadCities.empty();
        List<RoadLimitRule> rules = List.of();
        try (InputStream input = resource("road/cities.json")) {
            if (input != null) {
                cities = RoadCities.load(input);
            }
        } catch (Exception e) {
            LOGGER.warn("Road cities not loaded", e);
        }
        try (InputStream input = resource("road/speed-limits.json")) {
            if (input != null) {
                rules = new ObjectMapper().configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false)
                        .readValue(input, new TypeReference<List<RoadLimitRule>>() { });
            }
        } catch (Exception e) {
            LOGGER.warn("Road speed limits not loaded", e);
        }
        setData(new Data(null, cities, rules));
        try (InputStream input = resource("road/roads.json.gz")) {
            if (input != null) {
                long start = System.currentTimeMillis();
                RoadGraph graph = RoadGraph.load(new GZIPInputStream(new BufferedInputStream(input, 1 << 16)));
                setData(new Data(graph, cities, rules));
                LOGGER.info("Road map loaded: {} ways, {} nodes in {} ms", graph.wayCount(), graph.nodeCount(),
                        System.currentTimeMillis() - start);
            }
        } catch (Exception | OutOfMemoryError e) {
            LOGGER.warn("Road map not loaded, road alerts use straight lines", e);
        }
    }

    private void warn(String message, Throwable error) {
        long now = System.currentTimeMillis();
        if (now - lastWarning > 60_000) {
            lastWarning = now;
            LOGGER.warn(message, error);
        } else {
            LOGGER.debug(message, error);
        }
    }

    // ---------- input ----------

    private boolean heavy(long deviceId) {
        Device device = cacheManager != null ? cacheManager.getObject(Device.class, deviceId) : null;
        if (device == null) {
            return false;
        }
        String category = device.getCategory() != null ? device.getCategory().toLowerCase(Locale.ROOT) : "";
        return device.getBoolean("xm.vehicle.heavy") || category.equals("truck") || category.equals("bus");
    }

    private void submit(Fix fix) {
        if (executor == null) {
            process(fix);
            return;
        }
        executor.execute(() -> process(fix));
    }

    /** a live tracker position (XmartRoadHandler): read here, decided on the road alerts thread */
    public void onPosition(Position position) {
        try {
            Boolean ignition = position.hasAttribute(Position.KEY_IGNITION)
                    ? position.getBoolean(Position.KEY_IGNITION) : null;
            submit(new Fix(position.getDeviceId(), position.getLatitude(), position.getLongitude(),
                    position.getSpeed() * 1.852, position.getCourse(), position.getFixTime().getTime(), ignition,
                    position.getString(Position.KEY_ALARM), false, heavy(position.getDeviceId())));
        } catch (RuntimeException e) {
            warn("Road alert input failed", e);
        }
    }

    /**
     * Driver mode: the app is open in the car and sends the phone's GPS (every 1-2 s). While these are fresh
     * (under 10 s old) they are used for this vehicle instead of the tracker's positions.
     */
    public void onPhonePosition(long deviceId, double latitude, double longitude, double speedKmh, double course,
            long time) {
        try {
            submit(new Fix(deviceId, latitude, longitude, speedKmh, course, time, null, null, true,
                    heavy(deviceId)));
        } catch (RuntimeException e) {
            warn("Road alert input failed", e);
        }
    }

    void process(Fix fix) {
        try {
            RoadTripState st = states.computeIfAbsent(fix.deviceId(), id -> new RoadTripState());
            synchronized (st) {
                step(st, fix);
            }
        } catch (RuntimeException | StackOverflowError e) {
            warn("Road alert failed", e);
        }
    }

    RoadTripState state(long deviceId) {
        return states.get(deviceId);
    }

    // ---------- one position ----------

    private void step(RoadTripState st, Fix fix) {
        long now = clock.millis();
        if (fix.phone()) {
            st.lastPhoneAt = now;
        } else if (st.lastPhoneAt > 0 && now - st.lastPhoneAt < PHONE_FRESH) {
            return; // driver mode: the phone's GPS is used
        }
        long time = fix.time();
        if (st.lastTime > 0 && time <= st.lastTime) {
            return;
        }
        long gap = st.lastTime > 0 ? time - st.lastTime : 0;
        if (gap > 0) {
            st.addGap(gap);
        }
        boolean moving = fix.speed() >= MOVING;
        double course = fix.course();
        boolean courseValid = moving && !Double.isNaN(course) && course >= 0 && course <= 360;
        if (!courseValid && st.lastTime > 0
                && RoadGraph.distance(st.lastLat, st.lastLon, fix.latitude(), fix.longitude()) > 15) {
            course = RoadGraph.bearing(st.lastLat, st.lastLon, fix.latitude(), fix.longitude());
            courseValid = moving;
        }
        try {
            Data d = data();
            RoadCities.City city = d.cities().at(fix.latitude(), fix.longitude());
            trip(st, fix, moving, city);
            city(st, city, time);
            harsh(st, fix, gap, moving);
            if (moving) {
                if (st.driveStart == 0 || st.lastMovingTime == 0 || time - st.lastMovingTime >= STOP) {
                    st.driveStart = time;
                }
                if (st.firstMove == 0) {
                    st.firstMove = time;
                }
                st.lastMovingTime = time;
                st.lastMovingLat = fix.latitude();
                st.lastMovingLon = fix.longitude();
            }

            RoadGraph graph = d.graph();
            RoadGraph.Snap snap = graph != null
                    ? graph.snap(fix.latitude(), fix.longitude(), course, courseValid, st.lastWay, SNAP_DISTANCE)
                    : null;
            st.lastWay = snap != null ? snap.way() : -1;
            RoadGraph.Way way = snap != null ? graph.way(snap.way()) : null;
            if (moving && way != null && traffic != null) {
                try {
                    traffic.observe(fix.deviceId(), way.id(), snap.direction(), fix.speed(), time);
                } catch (RuntimeException e) {
                    warn("Road traffic failed", e);
                }
            }
            RoadSettings settings = settings();
            RoadLimits.Limit limit = limits.at(way, fix.latitude(), fix.longitude(), fix.heavy());
            boolean over = moving && limit.kmh() > 0 && fix.speed() > limit.kmh() + settings.getTolerance();
            st.overSince = over ? (st.overSince == 0 ? time : st.overSince) : 0;

            boolean harshPending = st.harshAt > 0 && time - st.harshAt < PENDING;
            if (!moving && !harshPending) {
                return;
            }
            List<RoadVoice.Group> groups = voice.groups(fix.deviceId());
            if (groups.isEmpty()) {
                return;
            }
            Ctx ctx = new Ctx();
            ctx.fix = fix;
            ctx.time = time;
            ctx.course = courseValid ? course : -1;
            ctx.st = st;
            ctx.graph = graph;
            ctx.speedMs = fix.speed() / 3.6;
            ctx.gapSeconds = st.reportGap() / 1000.0;
            ctx.tolerance = settings.getTolerance();
            ctx.limit = limit;
            ctx.motorway = limit.motorway();
            if (moving) {
                ctx.path = snap != null ? RoadAhead.walk(graph, snap, PATH_METERS)
                        : courseValid ? RoadAhead.straight(fix.latitude(), fix.longitude(), course, PATH_METERS)
                        : null;
                if (ctx.path != null) {
                    List<RoadIndex.Ahead> ahead = index.ahead(ctx.path, time);
                    ctx.areas = index.areasAhead(ctx.path, 3000, time);
                    ctx.cameras = RoadIndex.spots(ahead, Set.of(RoadPoint.CAMERA), CAMERA_MERGE);
                    for (String type : POINT_TYPES) {
                        List<RoadIndex.Spot> list = RoadIndex.spots(ahead, Set.of(type), POINT_MERGE);
                        if (!list.isEmpty()) {
                            ctx.spots.put(type, list);
                        }
                    }
                }
                if (weather != null && ctx.motorway && groups.stream().anyMatch(g -> g.prefs().on(RoadFeature.FOG))) {
                    try {
                        ctx.fog = weather.fogAt(fix.latitude(), fix.longitude(), fix.speed());
                    } catch (RuntimeException e) {
                        warn("Road weather failed", e);
                    }
                }
                traffic(ctx, groups, graph, snap);
            }
            decide(ctx, groups);
        } finally {
            st.lastTime = time;
            st.lastLat = fix.latitude();
            st.lastLon = fix.longitude();
            st.lastSpeed = fix.speed();
        }
    }

    private void trip(RoadTripState st, Fix fix, boolean moving, RoadCities.City city) {
        long time = fix.time();
        boolean ignitionOn = Boolean.TRUE.equals(fix.ignition()) && Boolean.FALSE.equals(st.lastIgnition);
        if (st.tripActive) {
            boolean ignitionOff = Boolean.FALSE.equals(fix.ignition()) && !moving;
            boolean longStop = st.lastMovingTime > 0 && time - st.lastMovingTime >= STOP;
            if (ignitionOff || longStop) {
                st.tripActive = false;
                if (st.firstMove > 0 && st.lastMovingTime > st.firstMove && trips != null) {
                    double lat = moving ? st.lastMovingLat : fix.latitude();
                    double lon = moving ? st.lastMovingLon : fix.longitude();
                    try {
                        trips.tripEnded(fix.deviceId(), lat, lon, st.tripStart, st.lastMovingTime);
                    } catch (RuntimeException e) {
                        warn("Road trips failed", e);
                    }
                }
            }
        }
        if (!st.tripActive && (moving || ignitionOn)) {
            st.newTrip(time, city == null);
            st.lastMovingTime = time;
        }
        if (fix.ignition() != null) {
            st.lastIgnition = fix.ignition();
        }
    }

    private void city(RoadTripState st, RoadCities.City city, long time) {
        if (city == null) {
            return;
        }
        boolean entered = st.city != null ? !st.city.equals(city.name()) : st.tripActive && st.tripOutsideCity;
        if (entered) {
            st.cityEntered = city;
            st.cityEnteredAt = time;
            for (RoadTripState.Group g : st.groups.values()) {
                g.budget = 0;
                g.summarySaid = false;
            }
        }
        st.city = city.name();
    }

    private void harsh(RoadTripState st, Fix fix, long gap, boolean moving) {
        boolean found = false;
        boolean braking = false;
        String alarm = fix.alarm();
        if (alarm != null) {
            if (alarm.contains(Position.ALARM_BRAKING)) {
                found = true;
                braking = true;
            } else if (alarm.contains(Position.ALARM_ACCELERATION)) {
                found = true;
            }
        }
        if (!found && st.lastTime > 0 && gap > 0 && gap <= 12_000 && (moving || st.lastSpeed >= MOVING)) {
            double dv = fix.speed() - st.lastSpeed;
            double dt = gap / 1000.0;
            if (dt <= 2.0 ? Math.abs(dv) >= 15 : Math.abs(dv) / 3.6 / dt > 3.5) {
                found = true;
                braking = dv < 0;
            }
        }
        if (found) {
            st.harshAt = fix.time();
            st.harshBraking = braking;
        }
    }

    // ---------- traffic: rush ahead, other route, usual trip ----------

    private static long pieceKey(int way, int direction) {
        return (long) way * 2 + (direction > 0 ? 1 : 0);
    }

    private static double defaultSpeed(RoadGraph.Way way) {
        if (way.maxspeed() > 0) {
            return way.maxspeed() * 0.85;
        }
        String highway = way.highway() != null ? way.highway() : "";
        return switch (highway) {
            case "motorway" -> 105;
            case "trunk" -> 75;
            case "primary" -> 50;
            case "secondary" -> 42;
            case "tertiary" -> 35;
            case "motorway_link", "trunk_link" -> 40;
            default -> 28;
        };
    }

    /** speeds of road pieces for one decision, asked once each (provider calls cost money) */
    private final class Speeds {
        private final RoadGraph graph;
        private final Map<Long, Double> free = new HashMap<>();
        private final Map<Long, Double> current = new HashMap<>();
        private int queries;

        Speeds(RoadGraph graph) {
            this.graph = graph;
        }

        double free(int way, int direction) {
            return free.computeIfAbsent(pieceKey(way, direction), k -> {
                double value = -1;
                try {
                    value = traffic.freeSpeed(graph.way(way).id(), direction);
                } catch (RuntimeException e) {
                    warn("Road traffic failed", e);
                }
                return value > 0 ? value : defaultSpeed(graph.way(way));
            });
        }

        /** current speed: asked of RoadTraffic (fleet, then provider) for a limited number of pieces */
        double current(int way, int direction, double lat, double lon) {
            Double known = current.get(pieceKey(way, direction));
            if (known != null) {
                return known;
            }
            double value = -1;
            if (queries < TRAFFIC_QUERIES) {
                queries++;
                try {
                    value = traffic.currentSpeed(graph.way(way).id(), direction, lat, lon);
                } catch (RuntimeException e) {
                    warn("Road traffic failed", e);
                }
            }
            current.put(pieceKey(way, direction), value);
            return value;
        }

        /** during the route search only known speeds: already asked, else the free fleet data, else free flow */
        double known(int way, int direction) {
            Double value = current.get(pieceKey(way, direction));
            if (value == null) {
                try {
                    value = traffic.fleetSpeed(graph.way(way).id(), direction);
                } catch (RuntimeException e) {
                    value = -1.0;
                }
            }
            return value > 0 ? Math.max(3, value) : free(way, direction);
        }

        RoadGraph.EdgeCost freeCost() {
            return (way, direction, meters) -> meters / (free(way, direction) / 3.6);
        }

        RoadGraph.EdgeCost trafficCost() {
            return (way, direction, meters) -> meters / (known(way, direction) / 3.6);
        }

        /** asks the current speed of every way of the route (up to the query limit) */
        void ask(RoadGraph.Route route) {
            Set<Long> asked = new HashSet<>();
            for (RoadGraph.Edge edge : route.edges()) {
                if (asked.add(pieceKey(edge.way(), edge.direction()))) {
                    current(edge.way(), edge.direction(), graph.latitude(edge.from()), graph.longitude(edge.from()));
                }
            }
        }
    }

    private void traffic(Ctx ctx, List<RoadVoice.Group> groups, RoadGraph graph, RoadGraph.Snap snap) {
        RoadTripState st = ctx.st;
        if (traffic == null || graph == null || snap == null || ctx.path == null || ctx.path.straight()) {
            return;
        }
        boolean wantRush = groups.stream().anyMatch(g -> g.prefs().on(RoadFeature.RUSH)
                || g.prefs().on(RoadFeature.ROUTE));
        boolean wantRoute = groups.stream().anyMatch(g -> g.prefs().on(RoadFeature.ROUTE));
        boolean wantUsual = groups.stream().anyMatch(g -> g.prefs().on(RoadFeature.USUAL_TRIP));
        long time = ctx.time;
        if (wantUsual && st.tripActive && !st.usualChecked) {
            st.usualChecked = true;
            try {
                RoadTripState.Usual usual = usualTrip(ctx, graph, snap);
                if (usual != null) {
                    st.usual = usual;
                    st.usualAt = time;
                }
            } catch (RuntimeException e) {
                warn("Road usual trip failed", e);
            }
        }
        if (wantRush && time - st.lastRushCheck >= RUSH_EVERY) {
            st.lastRushCheck = time;
            try {
                RoadTripState.Rush rush = rush(ctx, graph, snap, wantRoute);
                if (rush != null) {
                    st.rush = rush;
                    st.rushAt = time;
                }
            } catch (RuntimeException e) {
                warn("Road rush failed", e);
            }
        }
    }

    private RoadTrips.Destination destination(Fix fix) {
        if (trips == null) {
            return null;
        }
        try {
            return trips.usualDestination(fix.deviceId(), fix.latitude(), fix.longitude(), fix.time());
        } catch (RuntimeException e) {
            warn("Road trips failed", e);
            return null;
        }
    }

    static String mapsUrl(double lat, double lon) {
        return String.format(Locale.US, "https://www.google.com/maps/dir/?api=1&destination=%.6f,%.6f"
                + "&travelmode=driving", lat, lon);
    }

    private RoadTripState.Rush rush(Ctx ctx, RoadGraph graph, RoadGraph.Snap snap, boolean wantRoute) {
        Speeds speeds = new Speeds(graph);
        double reach = Math.max(2000, Math.min(5000, ctx.speedMs * 210));
        double extra = 0;
        RoadAhead.Piece jam = null;
        for (RoadAhead.Piece piece : ctx.path.pieces()) {
            if (piece.from() >= reach || piece.from() >= PATH_METERS) {
                break;
            }
            double length = Math.min(piece.to(), PATH_METERS) - piece.from();
            if (piece.way() < 0 || length < 50) {
                continue;
            }
            double current = speeds.current(piece.way(), piece.direction(), piece.midLat(), piece.midLon());
            double free = -1;
            try {
                free = traffic.freeSpeed(piece.wayId(), piece.direction());
            } catch (RuntimeException e) {
                warn("Road traffic failed", e);
            }
            if (current <= 0 || free <= 0) {
                continue;
            }
            current = Math.max(3, current);
            boolean jammed = current < 0.4 * free || current < 15 && free > 40;
            if (current < free) {
                extra += length / (current / 3.6) - length / (free / 3.6);
            }
            if (jammed && jam == null) {
                jam = piece;
            }
        }
        if (jam == null || extra < EXTRA_MIN) {
            return null;
        }
        String road = graph.way(jam.way()).label();
        int minutes = (int) Math.round(extra / 60);
        RoadTrips.Destination destination = wantRoute ? destination(ctx.fix) : null;
        RoadTripState.Suggestion suggestion = null;
        if (destination != null) {
            suggestion = suggestion(graph, snap, speeds, destination, jam.from());
        }
        return new RoadTripState.Rush(jam.wayId(), jam.from(), road, minutes, suggestion, destination != null);
    }

    private RoadTripState.Suggestion suggestion(RoadGraph graph, RoadGraph.Snap snap, Speeds speeds,
            RoadTrips.Destination destination, double jamAlong) {
        RoadGraph.Route normal = graph.route(snap, destination.latitude(), destination.longitude(),
                speeds.freeCost(), 300_000);
        if (normal == null) {
            return null;
        }
        speeds.ask(normal);
        RoadGraph.Route faster = graph.route(snap, destination.latitude(), destination.longitude(),
                speeds.trafficCost(), 300_000);
        if (faster == null) {
            return null;
        }
        speeds.ask(faster);
        double normalTime = graph.seconds(snap, normal, speeds.trafficCost());
        double fasterTime = graph.seconds(snap, faster, speeds.trafficCost());
        double saved = normalTime - fasterTime;
        if (saved < SAVE_MIN) {
            return null;
        }
        int k = 0;
        while (k < normal.edges().size() && k < faster.edges().size()
                && normal.edges().get(k).equals(faster.edges().get(k))) {
            k++;
        }
        if (k >= faster.edges().size()) {
            return null;
        }
        double along = normal.startMeters();
        for (int i = 0; i < k; i++) {
            along += normal.edges().get(i).meters();
        }
        if (along > jamAlong + 1) {
            return null; // the turn must come before the jam
        }
        double in = k > 0 ? graph.edgeBearing(normal.edges().get(k - 1)) : snap.bearing();
        double out = graph.edgeBearing(faster.edges().get(k));
        boolean left = RoadGraph.turn(in, out) < 0;
        String road = "";
        for (int i = k; i < Math.min(faster.edges().size(), k + 8) && road.isEmpty(); i++) {
            road = graph.way(faster.edges().get(i).way()).label();
        }
        return new RoadTripState.Suggestion(left, road, (int) Math.round(saved / 60),
                mapsUrl(destination.latitude(), destination.longitude()));
    }

    private RoadTripState.Usual usualTrip(Ctx ctx, RoadGraph graph, RoadGraph.Snap snap) {
        RoadTrips.Destination destination = destination(ctx.fix);
        if (destination == null || RoadGraph.distance(ctx.fix.latitude(), ctx.fix.longitude(),
                destination.latitude(), destination.longitude()) < 1000) {
            return null;
        }
        Speeds speeds = new Speeds(graph);
        RoadGraph.Route normal = graph.route(snap, destination.latitude(), destination.longitude(),
                speeds.freeCost(), 300_000);
        if (normal == null) {
            return null;
        }
        speeds.ask(normal);
        double extra = graph.seconds(snap, normal, speeds.trafficCost()) - normal.seconds();
        if (extra < USUAL_MIN) {
            return null;
        }
        return new RoadTripState.Usual(destination.name(), (int) Math.round(extra / 60));
    }

    // ---------- decisions per account group ----------

    private static void add(List<Candidate> out, RoadVoice.Prefs prefs, RoadFeature feature, int priority,
            Map<String, String> texts, String mapsUrl, Runnable onSent) {
        if (prefs.on(feature)) {
            out.add(new Candidate(feature, priority, texts, mapsUrl, onSent));
        }
    }

    private record Choice(Candidate candidate, RoadTripState.Group group, Set<Long> userIds) {
    }

    private void decide(Ctx ctx, List<RoadVoice.Group> groups) {
        Map<String, List<Choice>> chosen = new LinkedHashMap<>();
        for (RoadVoice.Group group : groups) {
            RoadTripState.Group g = ctx.st.groups.computeIfAbsent(group.prefs().toString(),
                    k -> new RoadTripState.Group());
            g.cleanup(ctx.time);
            List<Candidate> list = candidates(ctx, group.prefs(), g);
            if (list.isEmpty() || ctx.time - g.lastVoice < VOICE_GAP) {
                continue; // one message per 15 s: lower ones wait (still due next time) or are dropped
            }
            Candidate best = list.get(0);
            for (Candidate candidate : list) {
                if (candidate.priority() > best.priority()) {
                    best = candidate;
                }
            }
            String key = best.feature().key() + "|" + best.texts().get("ur") + "|" + best.mapsUrl();
            chosen.computeIfAbsent(key, k -> new ArrayList<>()).add(new Choice(best, g, group.userIds()));
        }
        for (List<Choice> choices : chosen.values()) {
            Candidate candidate = choices.get(0).candidate();
            Set<Long> users = new TreeSet<>();
            choices.forEach(choice -> users.addAll(choice.userIds()));
            int count = 0;
            try {
                count = voice.send(ctx.fix.deviceId(), candidate.feature(), candidate.texts(), candidate.mapsUrl(),
                        users);
            } catch (RuntimeException e) {
                warn("Road voice failed", e);
            }
            for (Choice choice : choices) {
                choice.candidate().onSent().run();
                if (count > 0) {
                    choice.group().lastVoice = ctx.time;
                }
            }
        }
    }

    private List<Candidate> candidates(Ctx ctx, RoadVoice.Prefs prefs, RoadTripState.Group g) {
        List<Candidate> out = new ArrayList<>();
        boolean moving = ctx.fix.speed() >= MOVING;
        if (moving && ctx.path != null) {
            cameras(ctx, prefs, g, out);
            points(ctx, prefs, g, out);
            areas(ctx, prefs, g, out);
        }
        if (moving) {
            others(ctx, prefs, g, out);
        }
        harsh(ctx, prefs, g, out);
        return out;
    }

    /** the mark of a camera spot (any member) still inside the 15 min repeat block, else null */
    /**
     * The camera was already seen in the last minutes in the same travel direction. Coming back the other way (after
     * a U-turn, on the other side of the road) is a new approach and is told again.
     */
    static RoadTripState.Mark markOf(RoadTripState.Group g, RoadIndex.Spot spot, long time, double course) {
        for (RoadIndex.Ahead a : spot.members()) {
            RoadTripState.Mark mark = g.spots.get(a.point().getId());
            if (mark != null && time - mark.time < REPEAT && !opposite(mark.course, course)) {
                return mark;
            }
        }
        return null;
    }

    static boolean opposite(double before, double now) {
        return before >= 0 && now >= 0 && RoadGraph.angleDiff(before, now) > 120;
    }

    private static RoadTripState.Mark mark(RoadTripState.Group g, RoadIndex.Spot spot, long time, double course) {
        RoadTripState.Mark existing = markOf(g, spot, time, course);
        RoadTripState.Mark mark = existing != null ? existing : new RoadTripState.Mark(time, course);
        for (RoadIndex.Ahead a : spot.members()) {
            g.spots.put(a.point().getId(), mark);
        }
        return mark;
    }

    static int roundSeconds(double seconds) {
        return (int) Math.max(5, Math.round(seconds / 5) * 5);
    }

    private void cameras(Ctx ctx, RoadVoice.Prefs prefs, RoadTripState.Group g, List<Candidate> out) {
        long time = ctx.time;
        double window = prefs.lead() + ctx.gapSeconds;
        boolean smart = "smart".equals(prefs.camera());
        boolean every = "every".equals(prefs.camera());
        boolean cameraOn = !"off".equals(prefs.camera()) && prefs.on(RoadFeature.CAMERA);
        int speed = (int) Math.round(ctx.fix.speed());
        double course = ctx.course;
        for (RoadIndex.Spot spot : ctx.cameras) {
            double t = spot.along() / ctx.speedMs;
            if (t > window) {
                break;
            }
            if (t < 8) {
                continue;
            }
            int limit = spot.limit() > 0 ? spot.limit() : ctx.limit.kmh();
            boolean over = limit > 0 && ctx.fix.speed() > limit + ctx.tolerance;
            int seconds = roundSeconds(t);
            RoadTripState.Mark known = markOf(g, spot, time, course);
            if (known == null) {
                if (t < 20) {
                    continue; // too late: it would only confuse
                }
                boolean normal = false;
                boolean note = false;
                boolean counts = false;
                if (every) {
                    normal = true;
                    counts = true;
                } else if (smart) {
                    int n = g.budget + 1;
                    if (n <= prefs.first()) {
                        normal = true;
                        counts = true;
                        note = n == prefs.first();
                    } else {
                        normal = spot.important() || time - g.lastCameraAlert >= CAMERA_QUIET;
                    }
                }
                boolean countIt = counts && cameraOn;
                if (over && prefs.on(RoadFeature.CAMERA_SPEED)) {
                    add(out, prefs, RoadFeature.CAMERA_SPEED, P_CAMERA_SPEED,
                            RoadTexts.cameraSpeed(seconds, speed, limit), null, () -> {
                                RoadTripState.Mark mark = mark(g, spot, time, course);
                                mark.told = true;
                                mark.speedTold = true;
                                g.lastCameraAlert = time;
                                if (countIt) {
                                    g.budget++;
                                }
                            });
                } else if (normal && cameraOn) {
                    boolean belt = !g.beltSaid && prefs.on(RoadFeature.SEAT_BELT);
                    boolean withNote = note;
                    add(out, prefs, RoadFeature.CAMERA, P_CAMERA, RoadTexts.camera(seconds, belt, withNote), null,
                            () -> {
                                mark(g, spot, time, course).told = true;
                                g.lastCameraAlert = time;
                                if (countIt) {
                                    g.budget++;
                                }
                                if (belt) {
                                    g.beltSaid = true;
                                }
                            });
                } else {
                    mark(g, spot, time, course); // passed quietly, still watched for over speed
                }
            } else if (over && prefs.on(RoadFeature.CAMERA_SPEED)) {
                if (!known.speedTold && t >= 20) {
                    add(out, prefs, RoadFeature.CAMERA_SPEED, P_CAMERA_SPEED,
                            RoadTexts.cameraSpeed(seconds, speed, limit), null, () -> {
                                known.told = true;
                                known.speedTold = true;
                                g.lastCameraAlert = time;
                            });
                } else if (known.speedTold && !known.reminder && t <= 22) {
                    add(out, prefs, RoadFeature.CAMERA_SPEED, P_CAMERA_SPEED,
                            RoadTexts.cameraReminder(speed, limit), null, () -> known.reminder = true);
                }
            }
        }
        if (smart && cameraOn && g.budget >= prefs.first() && !g.summarySaid) {
            List<RoadIndex.Spot> within = ctx.cameras.stream().filter(s -> s.along() <= PATH_METERS).toList();
            if (within.size() >= 5) {
                int km = (int) Math.max(1, Math.round(within.get(within.size() - 1).along() / 1000));
                add(out, prefs, RoadFeature.CAMERA, P_CAMERA - 5, RoadTexts.cameraSummary(km, within.size()), null,
                        () -> g.summarySaid = true);
            }
        }
    }

    static boolean schoolTime(long time) {
        ZonedDateTime local = Instant.ofEpochMilli(time).atZone(RoadVoice.ZONE);
        LocalTime clockTime = local.toLocalTime();
        return local.getDayOfWeek() != DayOfWeek.SUNDAY && !clockTime.isBefore(LocalTime.of(7, 0))
                && clockTime.isBefore(LocalTime.of(14, 30));
    }

    private static boolean spotSaid(RoadTripState.Group g, RoadIndex.Spot spot, long time) {
        for (RoadIndex.Ahead a : spot.members()) {
            if (g.blocked("pt:" + a.point().getId(), time, REPEAT)) {
                return true;
            }
        }
        return false;
    }

    private static Runnable saySpot(RoadTripState.Group g, RoadIndex.Spot spot, long time) {
        return () -> spot.members().forEach(a -> g.said.put("pt:" + a.point().getId(), time));
    }

    /** "this many metres ahead" with reports every gap seconds: the window grows so no report jumps over it */
    private static boolean near(Ctx ctx, double along, double base, double min) {
        return along >= min && along <= Math.max(base, base / 2 + ctx.speedMs * ctx.gapSeconds);
    }

    private String roadAt(Ctx ctx, double along) {
        RoadAhead.Piece piece = ctx.path.pieceAt(along);
        return piece != null && piece.way() >= 0 && ctx.graph != null ? ctx.graph.way(piece.way()).label() : "";
    }

    private void points(Ctx ctx, RoadVoice.Prefs prefs, RoadTripState.Group g, List<Candidate> out) {
        long time = ctx.time;
        double kmh = ctx.fix.speed();
        for (Map.Entry<String, List<RoadIndex.Spot>> entry : ctx.spots.entrySet()) {
            String type = entry.getKey();
            for (RoadIndex.Spot spot : entry.getValue()) {
                if (spotSaid(g, spot, time)) {
                    continue;
                }
                double along = spot.along();
                double t = along / ctx.speedMs;
                boolean twoMinutes = t >= 90 && t <= 150 && along >= 200;
                RoadPoint point = spot.first();
                Runnable said = saySpot(g, spot, time);
                int km = (int) Math.max(1, Math.round(along / 1000));
                Candidate candidate = switch (type) {
                    case RoadPoint.POLICE -> twoMinutes || ctx.motorway && along <= 3000 && along >= 300
                            ? new Candidate(RoadFeature.POLICE, P_CAMERA, RoadTexts.police(km,
                                    point.getAdded() > 0 ? Math.max(0, (time - point.getAdded()) / 60_000) : 0,
                                    spot.limit() > 0 ? spot.limit() : ctx.limit.kmh(), ctx.motorway), null, said)
                            : null;
                    case RoadPoint.TOLL -> twoMinutes
                            ? new Candidate(RoadFeature.TOLL, P_OTHER,
                                    RoadTexts.toll((int) Math.max(1, Math.round(t / 60)), spot.limit()), null, said)
                            : null;
                    case RoadPoint.SLOW -> twoMinutes && spot.limit() > 0 && kmh > spot.limit() + ctx.tolerance
                            ? new Candidate(ctx.motorway ? RoadFeature.MOTORWAY : RoadFeature.ROAD_LIMIT, P_LIMIT,
                                    RoadTexts.slow((int) Math.max(1, Math.round(t / 60)), spot.limit()), null, said)
                            : null;
                    case RoadPoint.BREAKER -> kmh > 25 && near(ctx, along, 300, 80)
                            ? new Candidate(RoadFeature.BREAKER, P_OTHER, RoadTexts.breaker(), null, said) : null;
                    case RoadPoint.SCHOOL -> schoolTime(time) && near(ctx, along, 300, 50)
                            ? new Candidate(RoadFeature.SCHOOL, P_OTHER, RoadTexts.school(), null, said) : null;
                    case RoadPoint.HOSPITAL -> near(ctx, along, 300, 50)
                            ? new Candidate(RoadFeature.SCHOOL, P_OTHER, RoadTexts.hospital(), null, said) : null;
                    case RoadPoint.RAILWAY -> near(ctx, along, 300, 50)
                            ? new Candidate(RoadFeature.RAILWAY, P_OTHER, RoadTexts.railway(), null, said) : null;
                    case RoadPoint.DANGER -> near(ctx, along, 500, 80)
                            ? new Candidate(RoadFeature.DANGER, P_OTHER, RoadTexts.danger(), null, said) : null;
                    // a jam reported by a driver (live 1 h): rush input for the next 2-5 km
                    case RoadStore.JAM -> along >= 300 && along <= Math.max(2000, Math.min(5000, ctx.speedMs * 210))
                            ? new Candidate(RoadFeature.RUSH, P_RUSH, RoadTexts.rushReported(
                                    along < 1000 ? 0 : km, roadAt(ctx, along)), null, said)
                            : null;
                    default -> null;
                };
                if (candidate != null) {
                    add(out, prefs, candidate.feature(), candidate.priority(), candidate.texts(), null,
                            candidate.onSent());
                    break; // the nearest due point of each type
                }
            }
        }
    }

    private void areas(Ctx ctx, RoadVoice.Prefs prefs, RoadTripState.Group g, List<Candidate> out) {
        long time = ctx.time;
        for (RoadIndex.Ahead area : ctx.areas) {
            RoadPoint point = area.point();
            String key = "area:" + point.getId();
            if (g.blocked(key, time, AREA_REPEAT)) {
                continue;
            }
            RoadFeature feature = switch (point.getType()) {
                case RoadPoint.CLOSURE -> RoadFeature.CLOSURE;
                case RoadPoint.FOG -> RoadFeature.FOG;
                default -> RoadFeature.DANGER;
            };
            add(out, prefs, feature, P_CLOSURE, RoadTexts.broadcast(point.getType(), point.getMessage()), null,
                    () -> g.said.put(key, time));
        }
        // fog on the motorway (weather), once per 30 minutes of a trip
        if (ctx.fog && !g.blocked("fog", time, AREA_REPEAT)) {
            add(out, prefs, RoadFeature.FOG, P_CLOSURE, RoadTexts.broadcast(RoadPoint.FOG, null), null,
                    () -> g.said.put("fog", time));
        }
    }

    private void others(Ctx ctx, RoadVoice.Prefs prefs, RoadTripState.Group g, List<Candidate> out) {
        RoadTripState st = ctx.st;
        long time = ctx.time;
        int speed = (int) Math.round(ctx.fix.speed());
        // road speed limit / motorway
        if (ctx.limit.kmh() > 0 && st.overSince > 0 && time - st.overSince >= OVER_FOR) {
            String key = "limit:" + ctx.limit.road();
            if (!g.blocked(key, time, ROAD_LIMIT_REPEAT)) {
                if (ctx.motorway) {
                    add(out, prefs, RoadFeature.MOTORWAY, P_LIMIT, RoadTexts.motorway(ctx.limit.kmh(), speed), null,
                            () -> g.said.put(key, time));
                } else {
                    add(out, prefs, RoadFeature.ROAD_LIMIT, P_LIMIT, RoadTexts.roadLimit(ctx.limit.kmh(), speed),
                            null, () -> g.said.put(key, time));
                }
            }
        }
        // seat belt at the start of a trip
        if (st.tripActive && !g.beltSaid && st.firstMove > 0 && time - st.firstMove < 5 * 60_000) {
            add(out, prefs, RoadFeature.SEAT_BELT, P_OTHER, RoadTexts.seatBelt(), null, () -> g.beltSaid = true);
        }
        // new city
        if (st.cityEntered != null && time - st.cityEnteredAt < 2 * 60_000) {
            String key = "city:" + st.cityEntered.name();
            if (!g.blocked(key, time, AREA_REPEAT)) {
                add(out, prefs, RoadFeature.NEW_CITY, P_OTHER + 5, RoadTexts.newCity(st.cityEntered), null,
                        () -> g.said.put(key, time));
            }
        }
        // rush ahead / other route
        RoadTripState.Rush rush = st.rush;
        if (rush != null && time - st.rushAt < PENDING) {
            String key = "jam:" + rush.wayId();
            if (!g.blocked(key, time, JAM_REPEAT)) {
                int km = rush.along() < 500 ? 0 : (int) Math.round(rush.along() / 1000);
                Runnable said = () -> g.said.put(key, time);
                RoadTripState.Suggestion suggestion = rush.suggestion();
                if (suggestion != null && prefs.on(RoadFeature.ROUTE)) {
                    add(out, prefs, RoadFeature.ROUTE, P_RUSH, RoadTexts.join(
                            RoadTexts.rush(km, rush.road(), rush.minutes(), false),
                            RoadTexts.route(suggestion.left(), suggestion.road(), suggestion.minutes())),
                            suggestion.mapsUrl(), said);
                } else {
                    add(out, prefs, RoadFeature.RUSH, P_RUSH,
                            RoadTexts.rush(km, rush.road(), rush.minutes(), !rush.destination()), null, said);
                }
            }
        }
        // usual trip at the start
        RoadTripState.Usual usual = st.usual;
        if (usual != null && time - st.usualAt < 2 * 60_000) {
            String key = "usual:" + st.tripStart;
            if (!g.blocked(key, time, 12 * 3600_000L)) {
                add(out, prefs, RoadFeature.USUAL_TRIP, P_RUSH, RoadTexts.usualTrip(usual.place(), usual.minutes()),
                        null, () -> g.said.put(key, time));
            }
        }
        // long drive without a break
        if (st.driveStart > 0 && time - st.driveStart >= LONG_DRIVE) {
            Long last = g.saidAt("longDrive");
            if (last == null || last < st.driveStart || time - last >= LONG_DRIVE_AGAIN) {
                int hours = (int) ((time - st.driveStart) / 3600_000L);
                add(out, prefs, RoadFeature.LONG_DRIVE, P_OTHER, RoadTexts.longDrive(hours), null,
                        () -> g.said.put("longDrive", time));
            }
        }
    }

    private void harsh(Ctx ctx, RoadVoice.Prefs prefs, RoadTripState.Group g, List<Candidate> out) {
        RoadTripState st = ctx.st;
        long time = ctx.time;
        if (st.harshAt > 0 && time - st.harshAt < PENDING && !g.blocked("harsh", time, HARSH_REPEAT)) {
            add(out, prefs, RoadFeature.HARSH, P_OTHER, RoadTexts.harsh(st.harshBraking), null,
                    () -> g.said.put("harsh", time));
        }
    }
}
