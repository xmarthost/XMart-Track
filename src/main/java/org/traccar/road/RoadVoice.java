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
import java.util.Map;

/**
 * OWNED BY the server-engine agent. Sends one road / owner voice message for a vehicle to the phones of its
 * accounts (Firebase data message, xmKind = "road" or "owner", xmRoadType = feature key), after checking each
 * account's switches (user attributes xm.road.*) and the server's.
 */
@Singleton
public class RoadVoice {

    /**
     * texts: "ur", "hi", "en". mapsUrl: optional Google Maps link (route suggestion), may be null.
     * Returns how many accounts it was sent to.
     */
    public int send(long deviceId, RoadFeature feature, Map<String, String> texts, String mapsUrl) {
        return 0;
    }
}
