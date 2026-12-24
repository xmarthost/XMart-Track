/*
 * Copyright 2026 XMart Track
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
package org.traccar.media;

import jakarta.inject.Singleton;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * AI dash cam alarms (ADAS / DMS, JT/T 808 active safety extension) that wait for their photo.
 * The camera reports the alarm in its location message and uploads the photo a few seconds later
 * to the attachment port, so the alarm is held here until the photo arrives (one notification
 * with the picture) or until {@link #WAIT_MILLIS} has passed (notification without picture).
 */
@Singleton
public class CameraAlarms {

    public static final long WAIT_MILLIS = 60_000;
    private static final long FORGET_MILLIS = 10 * 60_000;

    /** kind: the alarm the files belong to; alarm: the same while its notification still waits */
    public record Request(long deviceId, String uniqueId, String kind, String alarm, long time) {
        Request sent() {
            return new Request(deviceId, uniqueId, kind, null, time);
        }
    }

    private final Map<String, Request> requests = new ConcurrentHashMap<>();

    /** an alarm whose photo was asked for; alarm may be null for a plain capture */
    public void expect(String label, long deviceId, String uniqueId, String alarm) {
        long now = System.currentTimeMillis();
        requests.values().removeIf(request -> now - request.time() > FORGET_MILLIS);
        requests.put(label, new Request(deviceId, uniqueId, alarm, alarm, now));
    }

    public Request find(String label) {
        return requests.get(label);
    }

    /** the alarm for this photo, once; null if it was already sent without the photo */
    public String takeAlarm(String label) {
        Request request = requests.get(label);
        if (request == null || request.alarm() == null) {
            return null;
        }
        requests.put(label, request.sent());
        return request.alarm();
    }

    /** alarms of this vehicle whose photo did not come in time */
    public List<String> takeLate(long deviceId) {
        long now = System.currentTimeMillis();
        List<String> result = new ArrayList<>();
        for (var entry : requests.entrySet()) {
            Request request = entry.getValue();
            if (request.deviceId() == deviceId && request.alarm() != null && now - request.time() > WAIT_MILLIS) {
                result.add(request.alarm());
                requests.put(entry.getKey(), request.sent());
            }
        }
        return result;
    }

    /** ADAS (front camera) alarm type, item 0x64 */
    public static String adasAlarm(int type) {
        return switch (type) {
            case 0x01 -> "forwardCollision";
            case 0x02 -> "laneDeparture";
            case 0x03 -> "tooClose";
            case 0x04 -> "pedestrianCollision";
            case 0x05 -> "frequentLaneChange";
            case 0x06 -> "roadSignOverspeed";
            case 0x07 -> "obstacle";
            default -> null; // 0x10 road sign seen, 0x11 photo on request: events, not alarms
        };
    }

    /** DMS (driver camera) alarm type, item 0x65 */
    public static String dmsAlarm(int type) {
        return switch (type) {
            case 0x01 -> "fatigueDriving";
            case 0x02 -> "phoneCall";
            case 0x03 -> "smoking";
            case 0x04 -> "distraction";
            case 0x05 -> "driverAbsent";
            case 0x06 -> "cameraCovered";
            case 0x07 -> "seatbelt";
            case 0x08 -> "infraredBlocked";
            case 0x09 -> "yawning";
            default -> null; // 0x10 automatic photo, 0x11 driver changed
        };
    }

}
