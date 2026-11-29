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
package org.traccar.notificators;

import org.traccar.helper.model.UserUtil;
import org.traccar.model.Device;
import org.traccar.model.Event;
import org.traccar.model.Geofence;
import org.traccar.model.Position;
import org.traccar.model.Server;
import org.traccar.model.User;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * The texts customers get by SMS and WhatsApp. Every alert has a default text; the administrator can
 * change each one (server attributes xm.msg.sms.TYPE and xm.msg.wa.TYPE) with placeholders such as
 * {vehicle}, {time}, {address}, {map}, {speed}, {geofence}, {alarm}, {result} and {title}.
 */
public final class XmartMessages {

    public static final String SMS = "sms";
    public static final String WHATSAPP = "wa";
    public static final String ALARM_MOVEMENT = "alarmMovement";
    public static final List<String> PLACEHOLDERS = List.of(
            "vehicle", "time", "address", "map", "speed", "geofence", "alarm", "result", "title");

    public record Type(String type, String label, String title, String sms) {
    }

    private static final String WA_DEFAULT = "🚘 *{vehicle}*\n{title}\n🕒 {time}\n{details}\n\n_XMart Track_";

    public static final List<Type> TYPES = List.of(
            new Type(Event.TYPE_IGNITION_ON, "Engine ON (ACC ON)", "🟢 Vehicle started (ACC ON)",
                    "{vehicle}: Acc On Alarm :DateTime: {time} ,{map}"),
            new Type(Event.TYPE_IGNITION_OFF, "Engine OFF (ACC OFF)", "🔴 Vehicle stopped (ACC OFF)",
                    "{vehicle}: Acc Off Alarm :DateTime: {time} ,{map}"),
            new Type(Event.TYPE_DEVICE_OVERSPEED, "Overspeed", "⚠️ Overspeed",
                    "{vehicle} exceeds the speed {speed} km/h at {time} {map}"),
            new Type(Event.TYPE_GEOFENCE_ENTER, "Entered a geofence", "📥 Entered geofence {geofence}",
                    "{vehicle} has entered geofence {geofence} at {time}"),
            new Type(Event.TYPE_GEOFENCE_EXIT, "Left a geofence", "📤 Left geofence {geofence}",
                    "{vehicle} has exited geofence {geofence} at {time}"),
            new Type(Event.TYPE_ALARM, "Alarm (SOS, power cut, vibration ...)", "🚨 Alarm: {alarm}",
                    "{vehicle} alarm: {alarm} at {time} {map}"),
            new Type(ALARM_MOVEMENT, "Moving while the engine is OFF", "🚨 Vehicle moving while ACC is OFF",
                    "{vehicle}: moving while ACC is OFF at {time} {map}"),
            new Type(Event.TYPE_DEVICE_ONLINE, "Tracker online", "🟢 Device online",
                    "{vehicle} online at {time}"),
            new Type(Event.TYPE_DEVICE_OFFLINE, "Tracker offline", "⚪ Device offline",
                    "{vehicle} offline at {time}"),
            new Type(Event.TYPE_DEVICE_MOVING, "Vehicle moving", "🚗 Vehicle moving",
                    "{vehicle} moving at {time}"),
            new Type(Event.TYPE_DEVICE_STOPPED, "Vehicle stopped", "🅿️ Vehicle stopped",
                    "{vehicle} stopped at {time}"),
            new Type(Event.TYPE_COMMAND_RESULT, "Command reply", "💬 Command result",
                    "{vehicle} command result received: {result} at {time}"),
            new Type("test", "Test message", "✅ Test message from XMart Track",
                    "XMart Track test SMS: alerts will come to this number."));

    private static final Pattern PLACEHOLDER = Pattern.compile("\\{([a-zA-Z]+)\\}");

    private XmartMessages() {
    }

    public static String typeOf(Event event) {
        if (Event.TYPE_ALARM.equals(event.getType())
                && Position.ALARM_MOVEMENT.equals(event.getString(Position.KEY_ALARM))) {
            return ALARM_MOVEMENT;
        }
        return event.getType();
    }

    public static Type find(String type) {
        return TYPES.stream().filter(t -> t.type().equals(type)).findFirst().orElse(null);
    }

    public static String defaultText(String channel, String type) {
        Type found = find(type);
        if (WHATSAPP.equals(channel)) {
            return WA_DEFAULT;
        }
        return found != null ? found.sms() : null;
    }

    public static String key(String channel, String type) {
        return "xm.msg." + channel + "." + type;
    }

    /** the admin's text, or the default; null when there is neither (the caller keeps its own text) */
    public static String template(Server server, String channel, String type) {
        String custom = server != null ? server.getString(key(channel, type)) : null;
        if (custom != null && !custom.isBlank()) {
            return custom;
        }
        return defaultText(channel, type);
    }

    static String words(String key) {
        if (key == null) {
            return "";
        }
        return key.replaceAll("([a-z])([A-Z])", "$1 $2").toLowerCase(Locale.ROOT);
    }

    public static Map<String, String> values(
            Server server, User user, Event event, Position position, Device device, Geofence geofence) {
        SimpleDateFormat dateFormat = new SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.US);
        dateFormat.setTimeZone(UserUtil.getTimezone(server, user));
        Map<String, String> values = new LinkedHashMap<>();
        values.put("vehicle", device != null ? device.getName() : "Vehicle");
        values.put("time", dateFormat.format(event.getEventTime() != null ? event.getEventTime()
                : new Date()));
        values.put("geofence", geofence != null ? geofence.getName() : "");
        values.put("alarm", words(event.getString(Position.KEY_ALARM)));
        String speed = "";
        String address = "";
        String map = "";
        String result = "";
        if (position != null) {
            speed = String.format(Locale.US, "%.0f", position.getSpeed() * 1.852);
            address = position.getAddress() != null ? position.getAddress() : "";
            if (position.getLatitude() != 0 || position.getLongitude() != 0) {
                map = String.format(Locale.US, "https://maps.google.com/maps?q=%.6f,%.6f",
                        position.getLatitude(), position.getLongitude());
            }
            String reply = position.getString(Position.KEY_RESULT);
            result = reply != null ? reply : "";
        }
        values.put("speed", speed);
        values.put("address", address);
        values.put("map", map);
        values.put("result", result);
        Type type = find(typeOf(event));
        String title = type != null ? type.title() : "🔔 " + words(event.getType());
        values.put("title", fill(title, values));

        StringBuilder details = new StringBuilder();
        if (position != null) {
            if (Event.TYPE_DEVICE_OVERSPEED.equals(event.getType()) || position.getSpeed() > 0) {
                details.append("⚡ Speed: ").append(speed).append(" km/h\n");
            }
            if (!address.isBlank()) {
                details.append("📍 ").append(address).append('\n');
            }
            if (!map.isEmpty()) {
                details.append("🗺️ ").append(map);
            }
        }
        values.put("details", details.toString().strip());
        return values;
    }

    public static String fill(String template, Map<String, String> values) {
        Matcher matcher = PLACEHOLDER.matcher(template);
        StringBuilder result = new StringBuilder();
        while (matcher.find()) {
            String value = values.get(matcher.group(1));
            matcher.appendReplacement(result, Matcher.quoteReplacement(value != null ? value : matcher.group()));
        }
        matcher.appendTail(result);
        // no empty lines or dangling commas where a value was empty (e.g. no position for the map link)
        return result.toString().replaceAll("[ ,]+\n", "\n").replaceAll("\n{3,}", "\n\n")
                .replaceAll("[ ,]+$", "").strip();
    }

}
