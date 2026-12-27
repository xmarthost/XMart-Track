/*
 * Copyright 2026 XMart Track
 *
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

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import jakarta.inject.Inject;
import jakarta.inject.Singleton;
import java.io.IOException;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.LongSupplier;

/**
 * Fog on the M-2 motorway (feature fog): visibility from Open-Meteo, asked at most every 30 minutes per 0.25 degree
 * cell, only inside the M-2 corridor box. The engine calls {@link #fogAt(double, double)} (or the speed version)
 * for moving vehicles; the first call for a cell starts the lookup in the background and answers false.
 */
@Singleton
public class RoadWeather {

    private static final Logger LOGGER = LoggerFactory.getLogger(RoadWeather.class);

    static final double SOUTH = 31.45;
    static final double NORTH = 33.75;
    static final double WEST = 72.85;
    static final double EAST = 74.45;
    static final double CELL = 0.25;
    static final long REFRESH = 30 * 60_000L;
    static final double FOG_VISIBILITY = 1000;
    static final double MIN_SPEED = 60;

    private record Reading(long time, double visibility) {
    }

    private final RoadTraffic.Fetcher fetcher;
    private final LongSupplier clock;
    private final Map<Long, Reading> cells = new ConcurrentHashMap<>();
    private final Set<Long> pending = ConcurrentHashMap.newKeySet();
    private volatile boolean warned;

    @Inject
    public RoadWeather() {
        this(RoadTraffic.httpFetcher(), System::currentTimeMillis);
    }

    public RoadWeather(RoadTraffic.Fetcher fetcher, LongSupplier clock) {
        this.fetcher = fetcher;
        this.clock = clock;
    }

    public static boolean inCorridor(double lat, double lon) {
        return lat >= SOUTH && lat <= NORTH && lon >= WEST && lon <= EAST;
    }

    /** fog for a vehicle driving here: only on the motorway corridor and above 60 km/h */
    public boolean fogAt(double lat, double lon, double speedKmh) {
        return speedKmh > MIN_SPEED && fogAt(lat, lon);
    }

    /** visibility under 1000 m here (last reading of this cell, at most 30 minutes old); false when unknown */
    public boolean fogAt(double lat, double lon) {
        if (!inCorridor(lat, lon)) {
            return false;
        }
        long row = (long) Math.floor(lat / CELL);
        long column = (long) Math.floor(lon / CELL);
        long key = row * 100_000L + column;
        long now = clock.getAsLong();
        Reading reading = cells.get(key);
        if ((reading == null || now - reading.time() >= REFRESH) && pending.add(key)) {
            String url = String.format(Locale.US,
                    "https://api.open-meteo.com/v1/forecast?latitude=%.3f&longitude=%.3f&current=visibility",
                    (row + 0.5) * CELL, (column + 0.5) * CELL);
            CompletableFuture<String> future;
            try {
                future = fetcher.get(url);
            } catch (RuntimeException e) {
                future = CompletableFuture.failedFuture(e);
            }
            future.whenComplete((body, error) -> {
                try {
                    double visibility = -1;
                    if (error == null) {
                        visibility = RoadStoreFiles.MAPPER.readTree(body).path("current").path("visibility")
                                .asDouble(-1);
                    } else {
                        warnOnce("Weather could not be reached: " + error.getMessage());
                    }
                    cells.put(key, new Reading(clock.getAsLong(), visibility));
                } catch (IOException | RuntimeException e) {
                    warnOnce("Weather answer could not be read: " + e.getMessage());
                    cells.put(key, new Reading(clock.getAsLong(), -1));
                } finally {
                    pending.remove(key);
                }
            });
            reading = cells.get(key);
        }
        return reading != null && now - reading.time() < 2 * REFRESH
                && reading.visibility() >= 0 && reading.visibility() < FOG_VISIBILITY;
    }

    private void warnOnce(String message) {
        if (!warned) {
            warned = true;
            LOGGER.warn(message);
        }
    }

}
