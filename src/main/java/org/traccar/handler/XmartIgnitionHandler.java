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

import org.traccar.model.Device;
import org.traccar.model.Position;
import org.traccar.session.cache.CacheManager;

import jakarta.inject.Inject;

/**
 * XMart: engine on/off for trackers whose ACC input stays ON when the engine is off.
 * Video cameras (H20P, H18P, other JT/T 1078 dash cams) are often wired with ACC on constant power so the
 * cameras keep working while parked; they then always report ACC ON and a parked car shows "Idle" for hours.
 * Vehicle attribute {@value #KEY_SOURCE}: "acc" = trust the tracker's ACC input (default for normal trackers),
 * "auto" = the engine runs only while the vehicle has the voltage of a running engine (alternator charging,
 * above 13.2 V or 26.4 V for 24 V trucks) or moved in the last 5 minutes (default for video cameras).
 * ACC OFF from the tracker is always trusted. The tracker's own value is kept as {@value #KEY_ACC_WIRE}.
 */
public class XmartIgnitionHandler extends BasePositionHandler {

    public static final String KEY_SOURCE = "xm.ignitionFrom";
    public static final String KEY_ACC_WIRE = "accWire";
    public static final String KEY_MOVED_AT = "xmMovedAt";

    static final long MOVE_WINDOW_MS = 5 * 60 * 1000;
    static final double MOVING_KNOTS = 3.0; // about 5.5 km/h: GPS drift of a parked car stays below this

    private final CacheManager cacheManager;

    @Inject
    public XmartIgnitionHandler(CacheManager cacheManager) {
        this.cacheManager = cacheManager;
    }

    static boolean isVideoDevice(Device device, Position position, Position last) {
        if (device == null) {
            return false;
        }
        if (device.hasAttribute("videoChannels")
                || position.hasAttribute("videoChannels")
                || last != null && last.hasAttribute("videoChannels")) {
            return true;
        }
        String model = device.getModel();
        if (model == null) {
            return false;
        }
        String m = model.toUpperCase();
        return m.contains("VIDEO") || m.contains("H20P") || m.contains("H18P") || m.contains("1078");
    }

    static String sourceOf(Device device, Position position, Position last) {
        String set = device != null ? device.getString(KEY_SOURCE) : null;
        if ("acc".equals(set) || "auto".equals(set)) {
            return set;
        }
        return isVideoDevice(device, position, last) ? "auto" : "acc";
    }

    // the voltage of a running engine: the alternator charges the battery above its resting voltage
    static Boolean engineByVoltage(Position position) {
        Object value = position.getAttributes().get(Position.KEY_POWER);
        if (!(value instanceof Number)) {
            return null;
        }
        double volts = ((Number) value).doubleValue();
        if (volts < 8 || volts > 40) {
            return null; // not reported, or not a vehicle battery
        }
        return volts >= (volts > 18 ? 26.4 : 13.2);
    }

    static long timeOf(Position position) {
        return XmartStateHandler.timeOf(position);
    }

    static void apply(Device device, Position last, Position position) {
        if (!position.hasAttribute(Position.KEY_IGNITION)) {
            return;
        }
        long time = timeOf(position);
        boolean moving = position.getSpeed() > MOVING_KNOTS;
        long movedAt = moving ? time
                : last != null && last.hasAttribute(KEY_MOVED_AT) ? last.getLong(KEY_MOVED_AT) : 0;
        if (movedAt > 0) {
            position.set(KEY_MOVED_AT, movedAt);
        }
        if (!"auto".equals(sourceOf(device, position, last))) {
            return;
        }
        boolean acc = position.getBoolean(Position.KEY_IGNITION);
        position.set(KEY_ACC_WIRE, acc);
        if (!acc) {
            return; // ACC OFF is always right
        }
        boolean recentlyMoved = movedAt > 0 && time - movedAt < MOVE_WINDOW_MS && time >= movedAt;
        Boolean voltage = engineByVoltage(position);
        boolean engine = moving || recentlyMoved || Boolean.TRUE.equals(voltage);
        position.set(Position.KEY_IGNITION, engine);
    }

    @Override
    public void onPosition(Position position, Callback callback) {
        Device device = cacheManager.getObject(Device.class, position.getDeviceId());
        Position last = cacheManager.getPosition(position.getDeviceId());
        apply(device, last, position);
        callback.processed(false);
    }

}
