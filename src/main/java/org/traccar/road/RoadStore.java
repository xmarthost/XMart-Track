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
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.traccar.config.Config;

import jakarta.inject.Inject;
import jakarta.inject.Singleton;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.LongSupplier;
import java.util.regex.Pattern;

/**
 * OWNED BY the server-API agent. Everything the road alerts keep on disk (media/road/): camera data versions
 * (bundled road/cameras-*.csv + admin points), OSM points (road/points.json), user reports, admin broadcasts,
 * the speed table and the server settings. The engine only reads through the methods below.
 *
 * <p>Files in media/road: settings.json (600, holds the traffic key), versions.json + cameras-v&lt;n&gt;.json
 * (imported camera versions; version 1 = bundled), points-admin.json (admin points and admin edits of data
 * points, same id = override), reports.json, broadcasts.json, speed-limits.json, limits-log.jsonl, photos/.
 */
@Singleton
public class RoadStore {

    private static final Logger LOGGER = LoggerFactory.getLogger(RoadStore.class);

    public static final long POLICE_LIVE = 3 * 3600_000L;
    public static final long JAM_LIVE = 3600_000L;
    public static final double SAME_SPOT = 50;
    public static final String JAM = "jam";

    private static final long KEEP_REPORTS = 60 * 24 * 3600_000L;
    private static final int MAX_REPORTS = 5000;
    private static final int REPORTS_PER_HOUR = 30;
    private static final Pattern ID = Pattern.compile("[a-z]{2,4}-[A-Za-z0-9]{1,40}");
    private static final ZoneId ZONE = ZoneId.of("Asia/Karachi");
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm", Locale.US);

    private static final TypeReference<List<RoadPoint>> POINTS = new TypeReference<>() {
    };
    private static final TypeReference<List<RoadLimitRule>> LIMITS = new TypeReference<>() {
    };
    private static final TypeReference<List<VersionEntry>> VERSIONS = new TypeReference<>() {
    };

    /** one imported camera version (versions.json) */
    public record VersionEntry(int version, long time, String city, int count, long user) {
    }

    /** GET /versions row */
    public record Version(int version, String date, int count, boolean active) {
    }

    public record ImportResult(int version, int count) {
    }

    private final ObjectMapper mapper = RoadStoreFiles.MAPPER;
    private final Path folder;
    private final RoadStoreBundled bundled;
    private final LongSupplier clock;

    private List<RoadPoint> bundledCameras = List.of();
    private List<RoadPoint> osmPoints = List.of();
    private List<RoadLimitRule> bundledLimits = List.of();
    private List<RoadPoint> cameras = List.of();
    private List<VersionEntry> versions = new ArrayList<>();
    private List<RoadPoint> adminPoints = new ArrayList<>();
    private List<RoadPoint> reports = new ArrayList<>();
    private List<RoadPoint> broadcasts = new ArrayList<>();
    private List<RoadLimitRule> adminLimits;
    private RoadSettings settings = new RoadSettings();

    private volatile List<RoadPoint> merged = List.of();
    private volatile long nextExpiry = Long.MAX_VALUE;
    private final AtomicLong revision = new AtomicLong();

    @Inject
    public RoadStore(Config config) {
        this(RoadStoreFiles.roadFolder(config), RoadStoreBundled.classpath(), System::currentTimeMillis);
    }

    public RoadStore(Path folder, RoadStoreBundled bundled, LongSupplier clock) {
        this.folder = folder;
        this.bundled = bundled;
        this.clock = clock;
        load();
    }

    private synchronized void load() {
        List<RoadPoint> list = new ArrayList<>();
        for (String name : bundled.cameraFiles()) {
            try (InputStream input = bundled.open(name)) {
                if (input != null) {
                    list.addAll(RoadCsv.parseCameras(
                            new InputStreamReader(input, StandardCharsets.UTF_8), RoadCsv.cityFromFileName(name)));
                }
            } catch (IOException e) {
                LOGGER.warn("Road cameras {} could not be read: {}", name, e.getMessage());
            }
        }
        bundledCameras = List.copyOf(list);
        osmPoints = List.copyOf(readBundled("points.json", POINTS));
        bundledLimits = List.copyOf(readBundled("speed-limits.json", LIMITS));

        Path settingsFile = folder.resolve("settings.json");
        if (Files.exists(settingsFile)) {
            try {
                settings = mapper.readValue(settingsFile.toFile(), RoadSettings.class);
                cleanSettings(settings);
            } catch (IOException e) {
                LOGGER.warn("Road settings could not be read: {}", e.getMessage());
            }
        }
        versions = readFile("versions.json", VERSIONS);
        adminPoints = readFile("points-admin.json", POINTS);
        reports = readFile("reports.json", POINTS);
        broadcasts = readFile("broadcasts.json", POINTS);
        if (Files.exists(folder.resolve("speed-limits.json"))) {
            adminLimits = readFile("speed-limits.json", LIMITS);
        }
        List<RoadPoint> version = loadVersion(settings.getDataVersion());
        if (version == null) {
            settings.setDataVersion(1);
            version = bundledCameras;
        }
        cameras = version;
        rebuild();
    }

    private <T> List<T> readBundled(String name, TypeReference<List<T>> type) {
        try (InputStream input = bundled.open(name)) {
            if (input != null) {
                List<T> result = mapper.readValue(input, type);
                return result != null ? result : List.of();
            }
        } catch (IOException e) {
            LOGGER.warn("Road data {} could not be read: {}", name, e.getMessage());
        }
        return List.of();
    }

    private <T> List<T> readFile(String name, TypeReference<List<T>> type) {
        Path file = folder.resolve(name);
        if (Files.exists(file)) {
            try {
                List<T> result = mapper.readValue(file.toFile(), type);
                if (result != null) {
                    return new ArrayList<>(result);
                }
            } catch (IOException e) {
                LOGGER.warn("Road file {} could not be read: {}", name, e.getMessage());
            }
        }
        return new ArrayList<>();
    }

    private void writeFile(String name, Object value) {
        try {
            RoadStoreFiles.writeJson(folder.resolve(name), value, false);
        } catch (IOException e) {
            LOGGER.warn("Road file {} could not be saved: {}", name, e.getMessage());
        }
    }

    private List<RoadPoint> loadVersion(int version) {
        if (version <= 1) {
            return bundledCameras;
        }
        Path file = folder.resolve("cameras-v" + version + ".json");
        if (!Files.exists(file)) {
            return null;
        }
        try {
            return List.copyOf(mapper.readValue(file.toFile(), POINTS));
        } catch (IOException e) {
            LOGGER.warn("Camera version {} could not be read: {}", version, e.getMessage());
            return null;
        }
    }

    private static boolean live(RoadPoint point, long now) {
        return point.getActive() && (point.getExpires() <= 0 || point.getExpires() > now);
    }

    private static boolean liveReportType(String type) {
        return RoadPoint.POLICE.equals(type) || JAM.equals(type);
    }

    /** data points (active camera version + OSM) with the admin points / admin edits applied */
    private Map<String, RoadPoint> basePoints() {
        Map<String, RoadPoint> byId = new LinkedHashMap<>();
        for (RoadPoint point : cameras) {
            byId.put(point.getId(), point);
        }
        for (RoadPoint point : osmPoints) {
            byId.putIfAbsent(point.getId(), point);
        }
        for (RoadPoint point : adminPoints) {
            byId.put(point.getId(), point);
        }
        return byId;
    }

    private synchronized void rebuild() {
        long now = clock.getAsLong();
        List<RoadPoint> result = new ArrayList<>();
        long next = Long.MAX_VALUE;
        List<RoadPoint> all = new ArrayList<>(basePoints().values());
        for (RoadPoint point : reports) {
            if (liveReportType(point.getType())) {
                all.add(point);
            }
        }
        all.addAll(broadcasts);
        for (RoadPoint point : all) {
            if (live(point, now)) {
                result.add(point);
                if (point.getExpires() > 0) {
                    next = Math.min(next, point.getExpires());
                }
            }
        }
        merged = Collections.unmodifiableList(result);
        nextExpiry = next;
        revision.incrementAndGet();
    }

    /** every active point now: cameras of the active data version + admin points + OSM points + live reports
     *  (police 3 h) + active broadcasts. Expired ones left out. */
    public List<RoadPoint> points() {
        if (clock.getAsLong() >= nextExpiry) {
            synchronized (this) {
                if (clock.getAsLong() >= nextExpiry) {
                    rebuild();
                }
            }
        }
        return merged;
    }

    /** grows by one whenever points() would return something different (engine rebuilds its grid then) */
    public long revision() {
        points();
        return revision.get();
    }

    /** bundled speed table merged with admin edits */
    public synchronized List<RoadLimitRule> limits() {
        return adminLimits != null ? List.copyOf(adminLimits) : bundledLimits;
    }

    public synchronized RoadSettings settings() {
        return settings;
    }

    // ---- admin points ----

    public static boolean validId(String id) {
        return id != null && ID.matcher(id).matches();
    }

    /** every point with the admin edits applied, also switched off ones when includeInactive (admin map) */
    public synchronized List<RoadPoint> allPoints(boolean includeInactive) {
        if (!includeInactive) {
            return points();
        }
        return new ArrayList<>(basePoints().values());
    }

    public synchronized RoadPoint point(String id) {
        RoadPoint point = basePoints().get(id);
        if (point == null) {
            point = find(reports, id);
        }
        if (point == null) {
            point = find(broadcasts, id);
        }
        return point;
    }

    private static RoadPoint find(List<RoadPoint> list, String id) {
        for (RoadPoint point : list) {
            if (point.getId().equals(id)) {
                return point;
            }
        }
        return null;
    }

    private String newId(String prefix) {
        long value = clock.getAsLong();
        while (point(prefix + "-" + value) != null) {
            value += 1;
        }
        return prefix + "-" + value;
    }

    public synchronized RoadPoint addPoint(RoadPoint point, long userId) {
        point.setId(newId("adm"));
        point.setSource("admin");
        point.setActive(true);
        point.setAdded(clock.getAsLong());
        point.setAddedBy(userId);
        adminPoints.add(point);
        writeFile("points-admin.json", adminPoints);
        rebuild();
        return point;
    }

    /** move / edit / important / active; edits of data points are kept as an override with the same id */
    public synchronized RoadPoint updatePoint(String id, RoadPoint value) {
        RoadPoint old = basePoints().get(id);
        if (old == null) {
            return null;
        }
        value.setId(id);
        value.setSource(old.getSource());
        value.setAdded(old.getAdded());
        value.setAddedBy(old.getAddedBy());
        if (value.getPhoto() == null) {
            value.setPhoto(old.getPhoto());
        }
        if (value.getCity() == null) {
            value.setCity(old.getCity());
        }
        adminPoints.removeIf(p -> p.getId().equals(id));
        adminPoints.add(value);
        writeFile("points-admin.json", adminPoints);
        rebuild();
        return value;
    }

    /** switch off (active = false) */
    public synchronized boolean removePoint(String id) {
        RoadPoint old = basePoints().get(id);
        if (old == null) {
            return false;
        }
        RoadPoint copy = copy(old);
        copy.setActive(false);
        adminPoints.removeIf(p -> p.getId().equals(id));
        adminPoints.add(copy);
        writeFile("points-admin.json", adminPoints);
        rebuild();
        return true;
    }

    public Path photoFile(String id) {
        return validId(id) ? folder.resolve("photos").resolve(id + ".jpg") : null;
    }

    public synchronized boolean savePhoto(String id, byte[] jpeg) throws IOException {
        RoadPoint old = basePoints().get(id);
        Path file = photoFile(id);
        if (old == null || file == null) {
            return false;
        }
        RoadStoreFiles.write(file, jpeg, false);
        RoadPoint copy = copy(old);
        copy.setPhoto("api/xmart/road/photo/" + id);
        adminPoints.removeIf(p -> p.getId().equals(id));
        adminPoints.add(copy);
        writeFile("points-admin.json", adminPoints);
        rebuild();
        return true;
    }

    private static RoadPoint copy(RoadPoint point) {
        return RoadStoreFiles.MAPPER.convertValue(point, RoadPoint.class);
    }

    // ---- user reports ----

    /** police / jam: live at once for everyone (3 h / 1 h); camera / danger: pending until an admin approves */
    public synchronized RoadPoint report(
            String type, double latitude, double longitude, double heading, String note, long userId) {
        long now = clock.getAsLong();
        long recent = reports.stream().filter(r -> r.getAddedBy() == userId && r.getAdded() > now - 3600_000L)
                .count();
        if (recent >= REPORTS_PER_HOUR) {
            throw new IllegalStateException("Too many reports, please try again later");
        }
        RoadPoint point = new RoadPoint();
        point.setId(newId("rep"));
        point.setType(type);
        point.setLatitude(latitude);
        point.setLongitude(longitude);
        point.setHeading(heading);
        point.setNote(note);
        point.setSource("user");
        point.setAdded(now);
        point.setAddedBy(userId);
        if (liveReportType(type)) {
            point.setActive(true);
            point.setExpires(now + (RoadPoint.POLICE.equals(type) ? POLICE_LIVE : JAM_LIVE));
        } else {
            point.setActive(false);
        }
        reports.add(point);
        // old live reports stay 60 days (they show "frequent check spots"); pending ones until reviewed
        reports.removeIf(r -> liveReportType(r.getType()) && r.getExpires() < now - KEEP_REPORTS);
        while (reports.size() > MAX_REPORTS) {
            reports.remove(0);
        }
        writeFile("reports.json", reports);
        rebuild();
        return point;
    }

    public synchronized List<RoadPoint> pendingReports() {
        return reports.stream().filter(r -> !liveReportType(r.getType())).toList();
    }

    /** reports of the same type within 50 m (this one included; old police reports count too) */
    public synchronized int reportCount(RoadPoint point) {
        int count = 0;
        for (RoadPoint other : reports) {
            double meters = RoadStoreFiles.distance(
                    point.getLatitude(), point.getLongitude(), other.getLatitude(), other.getLongitude());
            if (Objects.equals(other.getType(), point.getType()) && meters <= SAME_SPOT) {
                count += 1;
            }
        }
        return count;
    }

    /** a pending report becomes an admin point (other pending reports at the same spot are closed with it) */
    public synchronized RoadPoint approveReport(String id, long userId) {
        RoadPoint report = find(reports, id);
        if (report == null || liveReportType(report.getType())) {
            return null;
        }
        RoadPoint point = copy(report);
        point.setId(newId("adm"));
        point.setActive(true);
        point.setExpires(0);
        point.setSource("user");
        adminPoints.add(point);
        reports.removeIf(r -> r == report || !liveReportType(r.getType())
                && Objects.equals(r.getType(), report.getType()) && RoadStoreFiles.distance(r.getLatitude(),
                r.getLongitude(), report.getLatitude(), report.getLongitude()) <= SAME_SPOT);
        writeFile("points-admin.json", adminPoints);
        writeFile("reports.json", reports);
        rebuild();
        return point;
    }

    public synchronized boolean rejectReport(String id) {
        boolean removed = reports.removeIf(r -> r.getId().equals(id));
        if (removed) {
            writeFile("reports.json", reports);
            rebuild();
        }
        return removed;
    }

    // ---- broadcasts ----

    public synchronized RoadPoint addBroadcast(RoadPoint point, long userId) {
        long now = clock.getAsLong();
        point.setId(newId("brc"));
        point.setSource("admin");
        point.setActive(true);
        point.setAdded(now);
        point.setAddedBy(userId);
        if (point.getRadius() <= 0) {
            point.setRadius(1000);
        }
        if (point.getExpires() <= now) {
            point.setExpires(now + 24 * 3600_000L);
        }
        broadcasts.removeIf(b -> !live(b, now));
        broadcasts.add(point);
        writeFile("broadcasts.json", broadcasts);
        rebuild();
        return point;
    }

    public synchronized List<RoadPoint> broadcasts() {
        long now = clock.getAsLong();
        return broadcasts.stream().filter(b -> live(b, now)).toList();
    }

    public synchronized boolean removeBroadcast(String id) {
        boolean removed = broadcasts.removeIf(b -> b.getId().equals(id));
        if (removed) {
            writeFile("broadcasts.json", broadcasts);
            rebuild();
        }
        return removed;
    }

    // ---- speed table ----

    public synchronized void saveLimits(List<RoadLimitRule> rules, long userId) throws IOException {
        List<RoadLimitRule> old = limits();
        Map<String, RoadLimitRule> before = new HashMap<>();
        for (RoadLimitRule rule : old) {
            if (rule.getId() != null) {
                before.put(rule.getId(), rule);
            }
        }
        List<RoadLimitRule> clean = new ArrayList<>();
        HashSet<String> ids = new HashSet<>();
        int index = 0;
        for (RoadLimitRule rule : rules) {
            index += 1;
            if (rule == null) {
                continue;
            }
            if (rule.getId() == null || rule.getId().isBlank() || !ids.add(rule.getId())) {
                String id = "rule-" + clock.getAsLong() + "-" + index;
                rule.setId(id);
                ids.add(id);
            }
            clean.add(rule);
        }
        long now = clock.getAsLong();
        StringBuilder log = new StringBuilder();
        for (RoadLimitRule rule : clean) {
            RoadLimitRule was = before.remove(rule.getId());
            if (was == null || was.getCar() != rule.getCar() || was.getHeavy() != rule.getHeavy()) {
                appendLog(log, now, userId, rule.getId(), rule.getRoad(), was, rule);
            }
        }
        for (RoadLimitRule was : before.values()) {
            appendLog(log, now, userId, was.getId(), was.getRoad(), was, null);
        }
        RoadStoreFiles.writeJson(folder.resolve("speed-limits.json"), clean, false);
        adminLimits = clean;
        if (!log.isEmpty()) {
            RoadStoreFiles.appendLine(folder.resolve("limits-log.jsonl"), log.substring(0, log.length() - 1));
        }
    }

    private void appendLog(StringBuilder log, long time, long userId, String id, String road,
            RoadLimitRule was, RoadLimitRule now) throws IOException {
        Map<String, Object> line = new LinkedHashMap<>();
        line.put("time", time);
        line.put("user", userId);
        line.put("id", id);
        line.put("road", road);
        line.put("old", was != null ? List.of(was.getCar(), was.getHeavy()) : null);
        line.put("new", now != null ? List.of(now.getCar(), now.getHeavy()) : null);
        log.append(mapper.writeValueAsString(line)).append('\n');
    }

    /** the change log of the speed table, newest last */
    public List<String> limitsLog() {
        Path file = folder.resolve("limits-log.jsonl");
        try {
            return Files.exists(file) ? Files.readAllLines(file, StandardCharsets.UTF_8) : List.of();
        } catch (IOException e) {
            return List.of();
        }
    }

    // ---- settings ----

    private static void cleanSettings(RoadSettings value) {
        if (value.getDefaults() == null) {
            value.setDefaults(new HashMap<>());
        }
        if (value.getServerOff() == null) {
            value.setServerOff(new HashSet<>());
        }
        if (value.getTrafficProvider() == null || value.getTrafficProvider().isBlank()) {
            value.setTrafficProvider("fleet");
        }
        value.setTolerance(Math.max(0, Math.min(30, value.getTolerance())));
        value.setMonthlyCap(Math.max(0, value.getMonthlyCap()));
    }

    /** an empty / missing trafficKey keeps the saved key; the data version is changed only by activate */
    public synchronized void saveSettings(RoadSettings value) throws IOException {
        if (value.getTrafficKey() == null || value.getTrafficKey().isBlank()) {
            value.setTrafficKey(settings.getTrafficKey());
        } else {
            value.setTrafficKey(value.getTrafficKey().trim());
        }
        value.setDataVersion(settings.getDataVersion());
        cleanSettings(value);
        RoadStoreFiles.writeJson(folder.resolve("settings.json"), value, true);
        settings = value;
    }

    private void writeSettings() throws IOException {
        RoadStoreFiles.writeJson(folder.resolve("settings.json"), settings, true);
    }

    // ---- camera data versions ----

    /** all cameras of this city are replaced by the CSV, other cities kept; the new version becomes active */
    public synchronized ImportResult importCameras(String csv, String city, long userId) throws IOException {
        String cleanCity = RoadCsv.cityFromFileName(city.trim());
        List<RoadPoint> imported = RoadCsv.parseCameras(csv, cleanCity);
        if (imported.isEmpty()) {
            throw new IllegalArgumentException("No camera rows in the file");
        }
        List<RoadPoint> next = new ArrayList<>();
        for (RoadPoint point : cameras) {
            if (point.getCity() == null || !point.getCity().equalsIgnoreCase(cleanCity)) {
                next.add(point);
            }
        }
        next.addAll(imported);
        int version = 2;
        for (VersionEntry entry : versions) {
            version = Math.max(version, entry.version() + 1);
        }
        RoadStoreFiles.writeJson(folder.resolve("cameras-v" + version + ".json"), next, false);
        versions.add(new VersionEntry(version, clock.getAsLong(), cleanCity, next.size(), userId));
        RoadStoreFiles.writeJson(folder.resolve("versions.json"), versions, false);
        cameras = List.copyOf(next);
        settings.setDataVersion(version);
        writeSettings();
        rebuild();
        return new ImportResult(version, imported.size());
    }

    public synchronized List<Version> versions() {
        List<Version> result = new ArrayList<>();
        int active = settings.getDataVersion();
        result.add(new Version(1, "bundled", bundledCameras.size(), active <= 1));
        for (VersionEntry entry : versions) {
            String date = DATE.format(Instant.ofEpochMilli(entry.time()).atZone(ZONE));
            result.add(new Version(entry.version(), date, entry.count(), entry.version() == active));
        }
        return result;
    }

    /** go back / forward to a data version */
    public synchronized boolean activate(int version) throws IOException {
        if (version > 1 && versions.stream().noneMatch(v -> v.version() == version)) {
            return false;
        }
        List<RoadPoint> list = loadVersion(version);
        if (list == null) {
            return false;
        }
        cameras = list;
        settings.setDataVersion(Math.max(1, version));
        writeSettings();
        rebuild();
        return true;
    }

    // ---- stats ----

    public synchronized Map<String, Object> stats() {
        long now = clock.getAsLong();
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("cameras", points().stream().filter(p -> RoadPoint.CAMERA.equals(p.getType())).count());
        result.put("points", points().size());
        result.put("reports", pendingReports().size());
        result.put("liveReports", reports.stream().filter(r -> liveReportType(r.getType()) && live(r, now)).count());
        result.put("broadcasts", broadcasts().size());
        result.put("version", settings.getDataVersion());
        return result;
    }

}
