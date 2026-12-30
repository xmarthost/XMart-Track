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

import java.util.Arrays;
import java.util.Optional;

/**
 * XMart road alerts: every voice feature (each one a switch on the app's Voice Alerts screen; see Use).
 * driver = spoken only on phones chosen as "I drive this car"; owner features use the normal voice vehicle choice.
 */
public enum RoadFeature {
    CAMERA("camera", true),
    CAMERA_SPEED("cameraSpeed", true),
    ROAD_LIMIT("roadLimit", true),
    MOTORWAY("motorway", true),
    POLICE("police", true),
    RUSH("rush", true),
    ROUTE("route", true),
    USUAL_TRIP("usualTrip", true, Use.REMOVED),
    SEAT_BELT("seatBelt", true),
    NEW_CITY("newCity", true),
    SCHOOL("school", true, Use.REMOVED),
    BREAKER("breaker", true, Use.REMOVED),
    TOLL("toll", true, Use.REMOVED),
    RAILWAY("railway", true, Use.REMOVED),
    DANGER("danger", true, Use.REMOVED),
    FOG("fog", true, Use.REMOVED),
    CLOSURE("closure", true),
    LONG_DRIVE("longDrive", true, Use.REMOVED),
    HARSH("harsh", true, Use.REMOVED),
    NIGHT("night", false, Use.OPT_IN),
    MAINTENANCE("maintenance", false, Use.REMOVED),
    DOCUMENTS("documents", false, Use.REMOVED),
    DAILY_SUMMARY("dailySummary", false, Use.REMOVED);

    /**
     * ON: on unless switched off; OPT_IN: off unless the account switched it on (user attribute xm.road.on);
     * REMOVED: never spoken (owner's choice, 2026-12-30: too many alerts, e.g. the same toll plaza again and again
     * while driving on the ring road).
     */
    public enum Use { ON, OPT_IN, REMOVED }

    private final String key;
    private final boolean driver;
    private final Use use;

    RoadFeature(String key, boolean driver) {
        this(key, driver, Use.ON);
    }

    RoadFeature(String key, boolean driver, Use use) {
        this.key = key;
        this.driver = driver;
        this.use = use;
    }

    public Use use() {
        return use;
    }

    public boolean removed() {
        return use == Use.REMOVED;
    }

    public String key() {
        return key;
    }

    public boolean driver() {
        return driver;
    }

    public static Optional<RoadFeature> of(String key) {
        return Arrays.stream(values()).filter(f -> f.key.equals(key)).findFirst();
    }
}
