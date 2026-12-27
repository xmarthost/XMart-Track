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
 * OWNED BY the server-API agent. Usual trips learned per vehicle (where trips end, by weekday and hour).
 */
@Singleton
public class RoadTrips {

    /** A usual destination: place and a short name ("Office", "Ghar" or the address), null when none. */
    public record Destination(double latitude, double longitude, String name, double share) {
    }

    /** a trip of this vehicle ended here (called by the engine when a trip ends) */
    public void tripEnded(long deviceId, double latitude, double longitude, long startTime, long endTime) {
    }

    /** the most likely destination for a trip starting now from here, or null */
    public Destination usualDestination(long deviceId, double latitude, double longitude, long time) {
        return null;
    }
}
