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
import java.util.Arrays;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.stream.Collectors;

/**
 * GT06 trackers (WanWay, Concox...) report "accident" from a simple shock sensor and "harsh braking" from a
 * loose threshold: starting the engine, a pothole or a light brake at 10 km/h set them off many times a day
 * (live data 2026-12-31: five "accidents" in one hour at 20-60 km/h, a "shock" on every engine start).
 * Both are kept only as a REAL harsh braking: the vehicle was doing at least 30 km/h and came (almost) to a
 * stop right after, in the same packet or within 20 seconds. Everything else from these alarms is dropped.
 */
public class XmartImpactHandler extends BasePositionHandler {

    public static final String KEY_FROM_SHOCK = "xmFromAccident";
    static final double FAST_KNOTS = 30 / 1.852;   // 30 km/h
    static final double STOPPED_KNOTS = 10 / 1.852; // 10 km/h
    static final long RECENT_MS = 30_000;          // the point before counts when at most this old
    static final long STOP_WITHIN_MS = 20_000;     // the stop must follow the jolt within this time

    private final CacheManager cacheManager;
    /** device -> time of a jolt at speed whose stop has not been seen yet */
    private final Map<Long, Long> pending = new ConcurrentHashMap<>();

    @Inject
    public XmartImpactHandler(CacheManager cacheManager) {
        this.cacheManager = cacheManager;
    }

    private static long timeOf(Position position) {
        return position.getFixTime() != null ? position.getFixTime().getTime() : System.currentTimeMillis();
    }

    private static void addAlarm(Position position, String alarm) {
        String now = position.getString(Position.KEY_ALARM);
        position.set(Position.KEY_ALARM, now == null || now.isEmpty() ? alarm : now + "," + alarm);
    }

    static void apply(Position position, Position last, Map<Long, Long> pending) {
        if (!"gt06".equals(position.getProtocol())) {
            return;
        }
        long time = timeOf(position);
        String alarm = position.getString(Position.KEY_ALARM);
        boolean jolt = alarm != null && Arrays.stream(alarm.split(","))
                .anyMatch(a -> a.equals(Position.ALARM_ACCIDENT) || a.equals(Position.ALARM_BRAKING));
        if (jolt) {
            String left = Arrays.stream(alarm.split(","))
                    .filter(a -> !a.isEmpty() && !a.equals(Position.ALARM_ACCIDENT)
                            && !a.equals(Position.ALARM_BRAKING))
                    .distinct()
                    .collect(Collectors.joining(","));
            if (left.isEmpty()) {
                position.getAttributes().remove(Position.KEY_ALARM);
            } else {
                position.set(Position.KEY_ALARM, left);
            }
            position.set(KEY_FROM_SHOCK, true);
            double before = last != null && time - timeOf(last) <= RECENT_MS ? last.getSpeed() : 0;
            if (before >= FAST_KNOTS && position.getSpeed() <= STOPPED_KNOTS) {
                addAlarm(position, Position.ALARM_BRAKING); // fast, and already stopped
                pending.remove(position.getDeviceId());
            } else if (Math.max(before, position.getSpeed()) >= FAST_KNOTS) {
                pending.put(position.getDeviceId(), time); // fast: a harsh braking if it stops right after
            }
            return;
        }
        Long jolted = pending.get(position.getDeviceId());
        if (jolted != null) {
            if (time - jolted > STOP_WITHIN_MS || time < jolted) {
                pending.remove(position.getDeviceId());
            } else if (position.getSpeed() <= STOPPED_KNOTS) {
                pending.remove(position.getDeviceId());
                addAlarm(position, Position.ALARM_BRAKING);
                position.set(KEY_FROM_SHOCK, true);
            }
        }
    }

    @Override
    public void onPosition(Position position, Callback callback) {
        apply(position, cacheManager.getPosition(position.getDeviceId()), pending);
        callback.processed(false);
    }

}
