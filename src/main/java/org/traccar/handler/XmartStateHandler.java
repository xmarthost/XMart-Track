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

    static void apply(Position last, Position position) {
        String state = stateOf(position);
        long time = position.getFixTime() != null ? position.getFixTime().getTime() : System.currentTimeMillis();
        String lastState = last != null ? last.getString(KEY_STATE) : null;
        boolean same = state.equals(lastState) && last.hasAttribute(KEY_SINCE);
        position.set(KEY_STATE, state);
        position.set(KEY_SINCE, same ? last.getLong(KEY_SINCE) : time);
        if ("moving".equals(state)) {
            boolean driving = "moving".equals(lastState) && last.hasAttribute(KEY_TRIP_START);
            position.set(KEY_TRIP_START, driving
                    ? last.getDouble(KEY_TRIP_START) : position.getDouble(Position.KEY_TOTAL_DISTANCE));
        } else {
            boolean stopped = last != null && lastState != null && !"moving".equals(lastState)
                    && last.hasAttribute(KEY_STOP_SINCE);
            position.set(KEY_STOP_SINCE, stopped ? last.getLong(KEY_STOP_SINCE) : time);
        }
    }

}
