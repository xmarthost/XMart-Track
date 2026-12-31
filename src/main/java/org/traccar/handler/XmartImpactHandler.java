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
import java.util.stream.Collectors;

/**
 * GT06 trackers (WanWay, Concox...) report "accident" from a simple shock sensor: a hard brake or a pothole sets
 * it off many times a day while the car simply drives on (live data 2026-12-31: five "accidents" in one hour at
 * 20-60 km/h). Such an alarm is shown as harsh braking when the vehicle is (or was a moment ago) moving, and as
 * vibration / shock when it is parked.
 */
public class XmartImpactHandler extends BasePositionHandler {

    static final double MOVING_KNOTS = 3.0; // about 5.5 km/h
    static final long RECENT_MS = 60_000;

    private final CacheManager cacheManager;

    @Inject
    public XmartImpactHandler(CacheManager cacheManager) {
        this.cacheManager = cacheManager;
    }

    static void apply(Position position, Position last) {
        String alarm = position.getString(Position.KEY_ALARM);
        if (alarm == null || !alarm.contains(Position.ALARM_ACCIDENT) || !"gt06".equals(position.getProtocol())) {
            return;
        }
        boolean moving = position.getSpeed() >= MOVING_KNOTS
                || last != null && last.getSpeed() >= MOVING_KNOTS && last.getFixTime() != null
                && position.getFixTime() != null
                && position.getFixTime().getTime() - last.getFixTime().getTime() <= RECENT_MS;
        String replacement = moving ? Position.ALARM_BRAKING : Position.ALARM_VIBRATION;
        position.set(Position.KEY_ALARM, Arrays.stream(alarm.split(","))
                .map(item -> item.equals(Position.ALARM_ACCIDENT) ? replacement : item)
                .distinct()
                .collect(Collectors.joining(",")));
        position.set("xmFromAccident", true);
    }

    @Override
    public void onPosition(Position position, Callback callback) {
        apply(position, cacheManager.getPosition(position.getDeviceId()));
        callback.processed(false);
    }

}
