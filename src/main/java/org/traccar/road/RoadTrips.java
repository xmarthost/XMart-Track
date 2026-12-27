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
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.traccar.config.Config;

import jakarta.inject.Inject;
import jakarta.inject.Singleton;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * OWNED BY the server-API agent. Usual trips learned per vehicle (where trips end, by weekday and hour).
 * Trip ends of the last 60 days (at most 300) in media/road/trips/&lt;deviceId&gt;.json; ends within 150 m are one
 * place. "Ghar" = the place where the vehicle stays overnight most, "Office" = the most frequent weekday daytime
 * place (Monday-Friday), other places have no name.
 */
@Singleton
public class RoadTrips {

    private static final Logger LOGGER = LoggerFactory.getLogger(RoadTrips.class);

    static final long KEEP = 60L * 24 * 3600_000L;
    static final int MAX_TRIPS = 300;
    static final double CLUSTER = 150;
    static final double HERE = 500;
    static final int WINDOW_MINUTES = 90;
    static final int MIN_VISITS = 3;
    static final double MIN_SHARE = 0.4;
    static final ZoneId ZONE = ZoneId.of("Asia/Karachi");

    private static final TypeReference<List<TripEnd>> TRIPS = new TypeReference<>() {
    };

    /** A usual destination: place and a short name ("Office", "Ghar" or the address), null when none. */
    public record Destination(double latitude, double longitude, String name, double share) {
    }

    /** one finished trip (where it ended, when it started and ended) */
    public record TripEnd(double latitude, double longitude, long startTime, long endTime) {
    }

    private static final class Cluster {
        private double latitude;
        private double longitude;
        private int size;
        private int overnight;
        private int daytime;

        private void add(TripEnd end) {
            latitude = (latitude * size + end.latitude()) / (size + 1);
            longitude = (longitude * size + end.longitude()) / (size + 1);
            size += 1;
        }
    }

    private final Path folder;
    private final Map<Long, List<TripEnd>> cache = new ConcurrentHashMap<>();

    @Inject
    public RoadTrips(Config config) {
        this(RoadStoreFiles.roadFolder(config).resolve("trips"));
    }

    public RoadTrips(Path folder) {
        this.folder = folder;
    }

    private List<TripEnd> trips(long deviceId) {
        return cache.computeIfAbsent(deviceId, id -> {
            Path file = folder.resolve(id + ".json");
            if (Files.exists(file)) {
                try {
                    return new ArrayList<>(RoadStoreFiles.MAPPER.readValue(file.toFile(), TRIPS));
                } catch (IOException e) {
                    LOGGER.warn("Trips of device {} could not be read: {}", id, e.getMessage());
                }
            }
            return new ArrayList<>();
        });
    }

    /** a trip of this vehicle ended here (called by the engine when a trip ends) */
    public void tripEnded(long deviceId, double latitude, double longitude, long startTime, long endTime) {
        List<TripEnd> list = trips(deviceId);
        List<TripEnd> copy;
        synchronized (list) {
            list.add(new TripEnd(latitude, longitude, startTime, endTime));
            list.sort((a, b) -> Long.compare(a.endTime(), b.endTime()));
            list.removeIf(t -> t.endTime() < endTime - KEEP);
            while (list.size() > MAX_TRIPS) {
                list.remove(0);
            }
            copy = List.copyOf(list);
        }
        try {
            RoadStoreFiles.writeJson(folder.resolve(deviceId + ".json"), copy, false);
        } catch (IOException e) {
            LOGGER.warn("Trips of device {} could not be saved: {}", deviceId, e.getMessage());
        }
    }

    /** the most likely destination for a trip starting now from here, or null */
    public Destination usualDestination(long deviceId, double latitude, double longitude, long time) {
        List<TripEnd> list;
        List<TripEnd> source = trips(deviceId);
        synchronized (source) {
            list = List.copyOf(source);
        }
        if (list.size() < MIN_VISITS) {
            return null;
        }
        List<Cluster> clusters = new ArrayList<>();
        int[] clusterOf = new int[list.size()];
        for (int i = 0; i < list.size(); i++) {
            TripEnd end = list.get(i);
            int found = -1;
            for (int c = 0; c < clusters.size(); c++) {
                Cluster cluster = clusters.get(c);
                if (RoadStoreFiles.distance(cluster.latitude, cluster.longitude, end.latitude(), end.longitude())
                        <= CLUSTER) {
                    found = c;
                    break;
                }
            }
            if (found < 0) {
                clusters.add(new Cluster());
                found = clusters.size() - 1;
            }
            clusters.get(found).add(end);
            clusterOf[i] = found;
        }
        // where the vehicle stays: from the end of one trip to the start of the next
        for (int i = 0; i + 1 < list.size(); i++) {
            ZonedDateTime parked = Instant.ofEpochMilli(list.get(i).endTime()).atZone(ZONE);
            ZonedDateTime left = Instant.ofEpochMilli(list.get(i + 1).startTime()).atZone(ZONE);
            Cluster cluster = clusters.get(clusterOf[i]);
            ZonedDateTime night = parked.toLocalDate().atTime(3, 0).atZone(ZONE);
            if (!night.isAfter(parked)) {
                night = night.plusDays(1);
            }
            if (!left.isBefore(night)) {
                cluster.overnight += 1;
            }
            if (!weekend(parked) && parked.getHour() < 12 && parked.getHour() >= 7
                    && left.toLocalDate().equals(parked.toLocalDate()) && left.getHour() >= 13) {
                cluster.daytime += 1;
            }
        }
        Cluster home = null;
        Cluster office = null;
        for (Cluster cluster : clusters) {
            if (cluster.overnight >= 2 && (home == null || cluster.overnight > home.overnight)) {
                home = cluster;
            }
        }
        for (Cluster cluster : clusters) {
            if (cluster != home && cluster.daytime >= MIN_VISITS
                    && (office == null || cluster.daytime > office.daytime)) {
                office = cluster;
            }
        }

        ZonedDateTime now = Instant.ofEpochMilli(time).atZone(ZONE);
        boolean nowWeekend = weekend(now);
        int nowMinute = now.getHour() * 60 + now.getMinute();
        int[] counts = new int[clusters.size()];
        int total = 0;
        for (int i = 0; i < list.size(); i++) {
            TripEnd end = list.get(i);
            ZonedDateTime start = Instant.ofEpochMilli(end.startTime()).atZone(ZONE);
            int minute = start.getHour() * 60 + start.getMinute();
            int difference = Math.abs(minute - nowMinute);
            difference = Math.min(difference, 24 * 60 - difference);
            if (weekend(start) != nowWeekend || difference > WINDOW_MINUTES) {
                continue;
            }
            Cluster cluster = clusters.get(clusterOf[i]);
            if (RoadStoreFiles.distance(cluster.latitude, cluster.longitude, latitude, longitude) <= HERE) {
                continue;
            }
            counts[clusterOf[i]] += 1;
            total += 1;
        }
        int best = -1;
        for (int c = 0; c < counts.length; c++) {
            if (counts[c] > 0 && (best < 0 || counts[c] > counts[best])) {
                best = c;
            }
        }
        if (best < 0 || counts[best] < MIN_VISITS || (double) counts[best] / total < MIN_SHARE) {
            return null;
        }
        Cluster cluster = clusters.get(best);
        String name = cluster == home ? "Ghar" : cluster == office ? "Office" : null;
        return new Destination(cluster.latitude, cluster.longitude, name, (double) counts[best] / total);
    }

    private static boolean weekend(ZonedDateTime time) {
        return time.getDayOfWeek() == DayOfWeek.SATURDAY || time.getDayOfWeek() == DayOfWeek.SUNDAY;
    }

}
