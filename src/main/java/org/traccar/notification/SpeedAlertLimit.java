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
package org.traccar.notification;

import java.util.HashMap;
import java.util.Map;

/**
 * Speed alerts of one vehicle (overspeed, road speed limit, motorway, speed near a camera; voice, push, WhatsApp
 * and SMS together): after two within 10 minutes, the next one only 15 minutes after the second (owner's rule,
 * 2026-12-30). Sends within 20 seconds of the last one are the same alert reaching more phones or channels.
 */
public final class SpeedAlertLimit {

    static final long WINDOW = 10 * 60_000L;
    static final long PAUSE = 15 * 60_000L;
    static final long SAME_ALERT = 20_000L;

    /** device id -> {time of the alert before the last, time of the last} */
    private static final Map<Long, long[]> SENT = new HashMap<>();

    private SpeedAlertLimit() {
    }

    /** whether a speed alert of this vehicle may go out now; an allowed one is counted */
    public static boolean allow(long deviceId, long now) {
        synchronized (SENT) {
            long[] sent = SENT.get(deviceId);
            if (sent == null) {
                SENT.put(deviceId, new long[] {Long.MIN_VALUE, now});
                return true;
            }
            if (now - sent[1] >= 0 && now - sent[1] < SAME_ALERT) {
                return true;
            }
            boolean twoClose = sent[0] != Long.MIN_VALUE && sent[1] - sent[0] <= WINDOW;
            if (twoClose && now - sent[1] < PAUSE) {
                return false;
            }
            SENT.put(deviceId, new long[] {sent[1], now});
            if (SENT.size() > 50_000) {
                SENT.entrySet().removeIf(e -> now - e.getValue()[1] > PAUSE);
            }
            return true;
        }
    }

    /** for tests */
    static void clear() {
        synchronized (SENT) {
            SENT.clear();
        }
    }

}
