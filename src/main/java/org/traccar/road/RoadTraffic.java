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

import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.traccar.config.Config;

import jakarta.inject.Inject;
import jakarta.inject.Singleton;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Deque;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.LongSupplier;
import java.util.function.Supplier;
import java.util.zip.GZIPInputStream;
import java.util.zip.GZIPOutputStream;

/**
 * OWNED BY the server-API agent. Traffic on road pieces: own fleet speeds (free) and, when the admin set a
 * provider + key, TomTom Traffic Flow (cached, monthly cap). A road piece = OSM way id + direction (+1 / -1).
 *
 * <p>Fleet: per piece the samples of the last 10 minutes (one per vehicle per minute); free speed = 85th
 * percentile of the last 14 days (one 5 km/h histogram per day, saved daily to media/road/free-speeds.json.gz).
 * Provider "google" is accepted but not supported yet: it works like "fleet".
 */
@Singleton
public class RoadTraffic {

    private static final Logger LOGGER = LoggerFactory.getLogger(RoadTraffic.class);

    static final long WINDOW = 10 * 60_000L;
    static final long PROVIDER_CACHE = 3 * 60_000L;
    static final int DAYS = 14;
    static final int BIN = 5;
    static final int BINS = 40; // 0-200 km/h
    static final int MIN_FREE_SAMPLES = 10;
    private static final ZoneId ZONE = ZoneId.of("Asia/Karachi");

    /** fetches a URL; returns the body or fails */
    public interface Fetcher {
        CompletableFuture<String> get(String url);
    }

    private record Sample(long time, long deviceId, double speed) {
    }

    private record Flow(long time, double current, double free) {
    }

    private static final class Piece {
        private final Deque<Sample> samples = new ArrayDeque<>();
        private final Map<Long, Long> lastMinute = new HashMap<>();
        private final int[] days = new int[DAYS];
        private final int[][] histograms = new int[DAYS][];
    }

    private final Path folder;
    private final Supplier<RoadSettings> settings;
    private final Fetcher fetcher;
    private final LongSupplier clock;

    private final Map<Long, Piece> pieces = new ConcurrentHashMap<>();
    private final Map<Long, Flow> flows = new ConcurrentHashMap<>();
    private final Set<Long> pending = ConcurrentHashMap.newKeySet();
    private final Object usageLock = new Object();
    private String usageMonth;
    private int usageCalls;
    private volatile int savedDay;
    private volatile boolean warned;

    @Inject
    public RoadTraffic(Config config, RoadStore store) {
        this(RoadStoreFiles.roadFolder(config), store::settings, httpFetcher(), System::currentTimeMillis);
    }

    public RoadTraffic(Path folder, Supplier<RoadSettings> settings, Fetcher fetcher, LongSupplier clock) {
        this.folder = folder;
        this.settings = settings;
        this.fetcher = fetcher;
        this.clock = clock;
        loadFreeSpeeds();
        loadUsage();
        savedDay = day(clock.getAsLong());
    }

    public static Fetcher httpFetcher() {
        HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
        return url -> client.sendAsync(
                HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(5)).GET().build(),
                HttpResponse.BodyHandlers.ofString()).thenApply(response -> {
                    if (response.statusCode() != 200) {
                        throw new IllegalStateException("HTTP " + response.statusCode());
                    }
                    return response.body();
                });
    }

    static long key(long wayId, int direction) {
        return wayId * 2 + (direction < 0 ? 1 : 0);
    }

    static int day(long time) {
        return (int) Instant.ofEpochMilli(time).atZone(ZONE).toLocalDate().toEpochDay();
    }

    /** a vehicle drove on this piece at this speed (called by the engine for moving positions) */
    public void observe(long deviceId, long wayId, int direction, double speedKmh, long time) {
        if (speedKmh < 0 || speedKmh > 250 || wayId == 0) {
            return;
        }
        Piece piece = pieces.computeIfAbsent(key(wayId, direction), k -> new Piece());
        synchronized (piece) {
            long minute = time / 60_000L;
            Long last = piece.lastMinute.get(deviceId);
            if (last != null && last >= minute) {
                return;
            }
            piece.lastMinute.put(deviceId, minute);
            piece.samples.addLast(new Sample(time, deviceId, speedKmh));
            prune(piece, time);
            if (speedKmh >= 5) {
                int day = day(time);
                int slot = Math.floorMod(day, DAYS);
                if (piece.days[slot] != day || piece.histograms[slot] == null) {
                    piece.days[slot] = day;
                    piece.histograms[slot] = new int[BINS];
                }
                piece.histograms[slot][Math.min(BINS - 1, (int) (speedKmh / BIN))] += 1;
            }
        }
        int today = day(clock.getAsLong());
        if (today != savedDay) {
            savedDay = today;
            Thread thread = new Thread(this::saveFreeSpeeds, "road-free-speeds");
            thread.setDaemon(true);
            thread.start();
        }
    }

    private static void prune(Piece piece, long now) {
        while (!piece.samples.isEmpty() && piece.samples.peekFirst().time() < now - WINDOW) {
            piece.samples.removeFirst();
        }
        piece.lastMinute.values().removeIf(m -> m < (now - WINDOW) / 60_000L);
    }

    /** fleet median of the last 10 minutes, or -1 with fewer than 2 vehicles and 3 samples */
    public double fleetSpeed(long wayId, int direction) {
        Piece piece = pieces.get(key(wayId, direction));
        if (piece == null) {
            return -1;
        }
        long now = clock.getAsLong();
        double[] speeds;
        Set<Long> devices = new HashSet<>();
        synchronized (piece) {
            prune(piece, now);
            speeds = new double[piece.samples.size()];
            int i = 0;
            for (Sample sample : piece.samples) {
                speeds[i++] = sample.speed();
                devices.add(sample.deviceId());
            }
        }
        if (devices.size() < 2 && speeds.length < 3) {
            return -1;
        }
        Arrays.sort(speeds);
        int middle = speeds.length / 2;
        return speeds.length % 2 == 1 ? speeds[middle] : (speeds[middle - 1] + speeds[middle]) / 2;
    }

    /**
     * current speed on the piece in km/h (fleet last 10 min, else provider), or -1 when unknown.
     * lat / lon = a point on the piece (for the provider).
     */
    public double currentSpeed(long wayId, int direction, double lat, double lon) {
        double fleet = fleetSpeed(wayId, direction);
        if (fleet >= 0) {
            return fleet;
        }
        Flow flow = providerFlow(wayId, direction, lat, lon);
        return flow != null && flow.current() >= 0 ? flow.current() : -1;
    }

    /** usual (free-flow) speed on the piece in km/h, learned from the fleet, or -1 when unknown */
    public double freeSpeed(long wayId, int direction) {
        double learned = learnedFreeSpeed(wayId, direction);
        if (learned >= 0) {
            return learned;
        }
        Flow flow = flows.get(key(wayId, direction));
        return flow != null && flow.free() > 0 ? flow.free() : -1;
    }

    double learnedFreeSpeed(long wayId, int direction) {
        Piece piece = pieces.get(key(wayId, direction));
        if (piece == null) {
            return -1;
        }
        int today = day(clock.getAsLong());
        int[] total = new int[BINS];
        int count = 0;
        synchronized (piece) {
            for (int slot = 0; slot < DAYS; slot++) {
                int[] histogram = piece.histograms[slot];
                if (histogram != null && today - piece.days[slot] < DAYS && today - piece.days[slot] >= 0) {
                    for (int i = 0; i < BINS; i++) {
                        total[i] += histogram[i];
                        count += histogram[i];
                    }
                }
            }
        }
        if (count < MIN_FREE_SAMPLES) {
            return -1;
        }
        int target = (int) Math.ceil(count * 0.85);
        int sum = 0;
        for (int i = 0; i < BINS; i++) {
            sum += total[i];
            if (sum >= target) {
                return i * BIN + BIN / 2.0;
            }
        }
        return (BINS - 1) * BIN + BIN / 2.0;
    }

    // ---- provider ----

    private Flow providerFlow(long wayId, int direction, double lat, double lon) {
        RoadSettings current = settings.get();
        if (current == null || !"tomtom".equals(current.getTrafficProvider())
                || current.getTrafficKey() == null || current.getTrafficKey().isBlank()) {
            return null;
        }
        long key = key(wayId, direction);
        long now = clock.getAsLong();
        Flow flow = flows.get(key);
        if (flow != null && now - flow.time() < PROVIDER_CACHE) {
            return flow;
        }
        if (!pending.add(key)) {
            return null;
        }
        if (!takeCall(current.getMonthlyCap())) {
            pending.remove(key);
            return null;
        }
        String url = String.format(Locale.US,
                "https://api.tomtom.com/traffic/services/4/flowSegmentData/absolute/10/json"
                + "?point=%.6f,%.6f&unit=KMPH&key=%s", lat, lon,
                URLEncoder.encode(current.getTrafficKey(), StandardCharsets.UTF_8));
        CompletableFuture<String> future;
        try {
            future = fetcher.get(url);
        } catch (RuntimeException e) {
            future = CompletableFuture.failedFuture(e);
        }
        future.whenComplete((body, error) -> {
            try {
                if (error != null) {
                    warnOnce("TomTom traffic could not be reached: " + error.getMessage());
                    flows.put(key, new Flow(clock.getAsLong(), -1, flow != null ? flow.free() : -1));
                } else {
                    JsonNode data = RoadStoreFiles.MAPPER.readTree(body).path("flowSegmentData");
                    flows.put(key, new Flow(clock.getAsLong(),
                            data.path("currentSpeed").asDouble(-1), data.path("freeFlowSpeed").asDouble(-1)));
                }
            } catch (IOException | RuntimeException e) {
                warnOnce("TomTom traffic answer could not be read: " + e.getMessage());
                flows.put(key, new Flow(clock.getAsLong(), -1, -1));
            } finally {
                pending.remove(key);
            }
        });
        Flow result = flows.get(key);
        return result != null && clock.getAsLong() - result.time() < PROVIDER_CACHE ? result : null;
    }

    private void warnOnce(String message) {
        if (!warned) {
            warned = true;
            LOGGER.warn(message);
        }
    }

    private static String month(long time) {
        return Instant.ofEpochMilli(time).atZone(ZONE).toLocalDate().toString().substring(0, 7);
    }

    /** one paid call, if the monthly cap allows it (cap 0 = no paid calls) */
    private boolean takeCall(int cap) {
        synchronized (usageLock) {
            String month = month(clock.getAsLong());
            if (!month.equals(usageMonth)) {
                usageMonth = month;
                usageCalls = 0;
            }
            if (usageCalls >= cap) {
                return false;
            }
            usageCalls += 1;
            try {
                RoadStoreFiles.writeJson(folder.resolve("traffic-usage.json"),
                        Map.of("month", usageMonth, "calls", usageCalls), false);
            } catch (IOException e) {
                warnOnce("Traffic usage could not be saved: " + e.getMessage());
            }
            return true;
        }
    }

    public int callsThisMonth() {
        synchronized (usageLock) {
            return month(clock.getAsLong()).equals(usageMonth) ? usageCalls : 0;
        }
    }

    private void loadUsage() {
        Path file = folder.resolve("traffic-usage.json");
        if (Files.exists(file)) {
            try {
                JsonNode node = RoadStoreFiles.MAPPER.readTree(file.toFile());
                usageMonth = node.path("month").asText(null);
                usageCalls = node.path("calls").asInt(0);
            } catch (IOException e) {
                LOGGER.warn("Traffic usage could not be read: {}", e.getMessage());
            }
        }
    }

    // ---- free speeds on disk ----

    /** saves the day histograms (called once a day by observe, and usable on shutdown) */
    public void saveFreeSpeeds() {
        int today = day(clock.getAsLong());
        Map<String, Object> data = new LinkedHashMap<>();
        for (Map.Entry<Long, Piece> entry : pieces.entrySet()) {
            Piece piece = entry.getValue();
            List<Object> days = new ArrayList<>();
            synchronized (piece) {
                for (int slot = 0; slot < DAYS; slot++) {
                    if (piece.histograms[slot] != null && today - piece.days[slot] < DAYS) {
                        days.add(Map.of("d", piece.days[slot], "h", piece.histograms[slot].clone()));
                    }
                }
            }
            if (!days.isEmpty()) {
                data.put(String.valueOf(entry.getKey()), days);
            }
        }
        try {
            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
            try (OutputStream output = new GZIPOutputStream(bytes)) {
                RoadStoreFiles.MAPPER.writeValue(output, data);
            }
            RoadStoreFiles.write(folder.resolve("free-speeds.json.gz"), bytes.toByteArray(), false);
        } catch (IOException e) {
            LOGGER.warn("Free speeds could not be saved: {}", e.getMessage());
        }
    }

    private void loadFreeSpeeds() {
        Path file = folder.resolve("free-speeds.json.gz");
        if (!Files.exists(file)) {
            return;
        }
        try (InputStream input = new GZIPInputStream(Files.newInputStream(file))) {
            JsonNode root = RoadStoreFiles.MAPPER.readTree(input);
            var fields = root.fields();
            while (fields.hasNext()) {
                var field = fields.next();
                Piece piece = new Piece();
                for (JsonNode day : field.getValue()) {
                    int number = day.path("d").asInt();
                    int slot = Math.floorMod(number, DAYS);
                    int[] histogram = new int[BINS];
                    JsonNode values = day.path("h");
                    for (int i = 0; i < BINS && i < values.size(); i++) {
                        histogram[i] = values.get(i).asInt();
                    }
                    piece.days[slot] = number;
                    piece.histograms[slot] = histogram;
                }
                pieces.put(Long.parseLong(field.getKey()), piece);
            }
        } catch (IOException | RuntimeException e) {
            LOGGER.warn("Free speeds could not be read: {}", e.getMessage());
        }
    }

}
