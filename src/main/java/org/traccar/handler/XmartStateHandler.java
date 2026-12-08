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
package org.traccar.handler;

import org.traccar.model.Position;
import org.traccar.session.cache.CacheManager;

import jakarta.inject.Inject;

/**
 * XMart: what the vehicle is doing and since when, kept on each position for the vehicle lists
 * (like "Static 25m", "Moving 40 km/h for 59m, 23.5 km", "Idle 12m"):
 * xmState (moving / idle / static), xmSince (start of this state, ms), xmStopSince (when it stopped,
 * also while idling) and xmTripStart (total distance when the drive started).
 */
public class XmartStateHandler extends BasePositionHandler {

    public static final String KEY_STATE = "xmState";
    public static final String KEY_SINCE = "xmSince";
    public static final String KEY_STOP_SINCE = "xmStopSince";
    public static final String KEY_TRIP_START = "xmTripStart";
    // when a driving vehicle stopped for a moment (traffic, signal): it stays "moving" this long
    public static final String KEY_PAUSE = "xmPause";
    static final long STOP_GRACE_MS = 3 * 60 * 1000;

    private final CacheManager cacheManager;

    @Inject
    public XmartStateHandler(CacheManager cacheManager) {
        this.cacheManager = cacheManager;
    }

    static String stateOf(Position position) {
        if (position.getBoolean(Position.KEY_MOTION)) {
            return "moving";
        }
        return position.getBoolean(Position.KEY_IGNITION) ? "idle" : "static";
    }

    @Override
    public void onPosition(Position position, Callback callback) {
        Position last = cacheManager.getPosition(position.getDeviceId());
        apply(last, position);
        callback.processed(false);
    }

    // a new tracker without a GPS fix yet gets the GPS start date (1980-01-06) as its time: never use
    // such a time, or a state carried over from it ("parked for 17137 days")
    static final long MIN_TIME = 946_684_800_000L; // 2000-01-01

    static boolean real(long time) {
        return time >= MIN_TIME;
    }

    static long timeOf(Position position) {
        if (position.getFixTime() != null && real(position.getFixTime().getTime())) {
            return position.getFixTime().getTime();
        }
        if (position.getDeviceTime() != null && real(position.getDeviceTime().getTime())) {
            return position.getDeviceTime().getTime();
        }
        if (position.getServerTime() != null) {
            return position.getServerTime().getTime();
        }
        return System.currentTimeMillis();
    }

    static void apply(Position last, Position position) {
        String state = stateOf(position);
        long time = timeOf(position);
        String lastState = last != null ? last.getString(KEY_STATE) : null;
        // a short stop in traffic or at a signal with the engine on is still part of the drive
        long pause = 0;
        if (!"moving".equals(state) && "moving".equals(lastState)) {
            pause = last.hasAttribute(KEY_PAUSE) && real(last.getLong(KEY_PAUSE)) ? last.getLong(KEY_PAUSE) : time;
            if ("idle".equals(state) && time - pause < STOP_GRACE_MS) {
                state = "moving";
                position.set(KEY_PAUSE, pause);
            }
        }
        boolean same = state.equals(lastState) && last.hasAttribute(KEY_SINCE) && real(last.getLong(KEY_SINCE));
        // idle after a long stop: idle (and stopped) since the moment the vehicle stopped
        long start = pause > 0 && !"moving".equals(state) ? pause : time;
        position.set(KEY_STATE, state);
        position.set(KEY_SINCE, same ? last.getLong(KEY_SINCE) : start);
        if ("moving".equals(state)) {
            boolean driving = "moving".equals(lastState) && last.hasAttribute(KEY_TRIP_START);
            position.set(KEY_TRIP_START, driving
                    ? last.getDouble(KEY_TRIP_START) : position.getDouble(Position.KEY_TOTAL_DISTANCE));
        } else {
            boolean stopped = last != null && lastState != null && !"moving".equals(lastState)
                    && last.hasAttribute(KEY_STOP_SINCE) && real(last.getLong(KEY_STOP_SINCE));
            position.set(KEY_STOP_SINCE, stopped ? last.getLong(KEY_STOP_SINCE) : start);
        }
    }

}
