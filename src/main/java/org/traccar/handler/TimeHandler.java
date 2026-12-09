/*
 * Copyright 2019 - 2025 Anton Tananaev (anton@traccar.org)
 *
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

import org.traccar.config.Config;
import org.traccar.config.Keys;
import org.traccar.helper.model.AttributeUtil;
import org.traccar.model.Position;
import org.traccar.session.cache.CacheManager;

import jakarta.inject.Inject;
import java.time.Duration;
import java.util.Arrays;
import java.util.Date;
import java.util.HashSet;
import java.util.Set;

public class TimeHandler extends BasePositionHandler {

    private static final long ROLLOVER_CYCLE = 1024 * Duration.ofDays(7).toMillis();
    private static final long ROLLOVER_THRESHOLD = ROLLOVER_CYCLE - Duration.ofDays(90).toMillis();

    private final CacheManager cacheManager;
    private final Set<String> overrideProtocols;

    @Inject
    public TimeHandler(Config config, CacheManager cacheManager) {

        this.cacheManager = cacheManager;
        String protocolList = config.getString(Keys.TIME_PROTOCOLS);
        if (protocolList != null) {
            overrideProtocols = new HashSet<>(Arrays.asList(protocolList.split("[, ]")));
        } else {
            overrideProtocols = null;
        }
    }

    @Override
    public void onPosition(Position position, Callback callback) {
        handleRollover(position);
        handleLocalTime(position);
        handleOverride(position);
        callback.processed(false);
    }

    private void handleRollover(Position position) {
        long currentTime = System.currentTimeMillis();
        position.setDeviceTime(adjustRollover(currentTime, position.getDeviceTime()));
        position.setFixTime(adjustRollover(currentTime, position.getFixTime()));
    }

    public static Date adjustRollover(long currentTime, Date time) {
        long positionTime = time.getTime();
        while (positionTime > OutdatedHandler.GPS_EPOCH && currentTime - positionTime > ROLLOVER_THRESHOLD) {
            positionTime += ROLLOVER_CYCLE;
        }
        return positionTime == time.getTime() ? time : new Date(positionTime);
    }

    private static final long LOCAL_TIME_MIN = Duration.ofMinutes(20).toMillis();
    private static final long LOCAL_TIME_MAX = Duration.ofHours(14).toMillis() + LOCAL_TIME_MIN;
    private static final long ZONE_STEP = Duration.ofMinutes(30).toMillis();

    /**
     * XMart: a tracker set to send its local time (e.g. Pakistan, GMT+5) instead of UTC reports a time hours in
     * the future, so alerts showed 17:21 at 12:21. A time cannot be in the future: it is moved back by the whole
     * time zone offset (in half hours), the same for the fix and the device time.
     */
    public static Date adjustLocalTime(long currentTime, Date time) {
        if (time == null) {
            return null;
        }
        long ahead = time.getTime() - currentTime;
        if (ahead < LOCAL_TIME_MIN || ahead > LOCAL_TIME_MAX) {
            return time;
        }
        long offset = Math.round((double) ahead / ZONE_STEP) * ZONE_STEP;
        return new Date(time.getTime() - offset);
    }

    private void handleLocalTime(Position position) {
        long currentTime = System.currentTimeMillis();
        position.setFixTime(adjustLocalTime(currentTime, position.getFixTime()));
        position.setDeviceTime(adjustLocalTime(currentTime, position.getDeviceTime()));
    }

    private void handleOverride(Position position) {
        String overrideType = AttributeUtil.lookup(cacheManager, Keys.TIME_OVERRIDE, position.getDeviceId());
        if (overrideType == null) {
            return;
        }
        if (overrideProtocols != null && !overrideProtocols.contains(position.getProtocol())) {
            return;
        }
        switch (overrideType) {
            case "serverTime":
                position.setDeviceTime(position.getServerTime());
                position.setFixTime(position.getServerTime());
                break;
            case "deviceTime":
            default:
                position.setFixTime(position.getDeviceTime());
                break;
        }
    }

}
