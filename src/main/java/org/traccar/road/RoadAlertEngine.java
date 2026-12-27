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
 * OWNED BY the server-engine agent. Decides the road alerts for each position (rules in
 * docs/PLAN-AI-VOICE-ROAD-ALERTS.md sections 2, 2A, 2B, 3, 5) and sends them with RoadVoice.
 */
@Singleton
public class RoadAlertEngine {

    /**
     * Driver mode: the app is open in the car and sends the phone's GPS (every 1-2 s). While these are fresh
     * (under 10 s old) they are used for this vehicle instead of the tracker's positions.
     */
    public void onPhonePosition(long deviceId, double latitude, double longitude, double speedKmh, double course,
            long time) {
    }
}
