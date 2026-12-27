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
 * XMart road alerts: every voice feature (each one a switch on the app's Voice Alerts screen, on by default).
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
    USUAL_TRIP("usualTrip", true),
    SEAT_BELT("seatBelt", true),
    NEW_CITY("newCity", true),
    SCHOOL("school", true),
    BREAKER("breaker", true),
    TOLL("toll", true),
    RAILWAY("railway", true),
    DANGER("danger", true),
    FOG("fog", true),
    CLOSURE("closure", true),
    LONG_DRIVE("longDrive", true),
    HARSH("harsh", true),
    NIGHT("night", false),
    MAINTENANCE("maintenance", false),
    DOCUMENTS("documents", false),
    DAILY_SUMMARY("dailySummary", false);

    private final String key;
    private final boolean driver;

    RoadFeature(String key, boolean driver) {
        this.key = key;
        this.driver = driver;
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
