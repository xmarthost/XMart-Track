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
import jakarta.inject.Singleton;

/**
 * OWNED BY the server-API agent. Traffic on road pieces: own fleet speeds (free) and, when the admin set a
 * provider + key, TomTom Traffic Flow (cached, monthly cap). A road piece = OSM way id + direction (+1 / -1).
 */
@Singleton
public class RoadTraffic {

    /** a vehicle drove on this piece at this speed (called by the engine for moving positions) */
    public void observe(long deviceId, long wayId, int direction, double speedKmh, long time) {
    }

    /**
     * current speed on the piece in km/h (fleet last 10 min, else provider), or -1 when unknown.
     * lat / lon = a point on the piece (for the provider).
     */
    public double currentSpeed(long wayId, int direction, double lat, double lon) {
        return -1;
    }

    /** usual (free-flow) speed on the piece in km/h, learned from the fleet, or -1 when unknown */
    public double freeSpeed(long wayId, int direction) {
        return -1;
    }
}
