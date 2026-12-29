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
package org.traccar.whatsapp;

import org.traccar.model.Event;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * The WhatsApp message templates XMart Track asks Meta to approve (official WhatsApp Business API), in Urdu
 * and English. {brand} is the account's brand name (footer and the welcome line), filled in when the template
 * is submitted. Every template except "connected" has a "View on map" button that opens Google Maps at the
 * vehicle's place (its variable is "lat,lon").
 */
public final class WaTemplates {

    /** one template: event key, Meta name, what each variable is, one example per variable, texts */
    public record Template(String key, String name, String label, List<String> variables, List<String> examples,
                           String en, String ur, boolean mapButton, boolean onByDefault) {

        public String body(String language, String brand) {
            return ("ur".equals(language) ? ur : en).replace("{brand}", brand);
        }

        public int count() {
            return variables.size();
        }
    }

    public static final String MAP_URL = "https://maps.google.com/maps?q=";
    public static final String MAP_EXAMPLE = "31.520400,74.358700";
    public static final String BUTTON_EN = "View on map";
    public static final String BUTTON_UR = "نقشے پر دیکھیں";
    public static final String CONNECTED = "connected";

    private static final List<String> VEHICLE_TIME_PLACE = List.of("vehicle", "time", "place");
    private static final List<String> EXAMPLE_TIME_PLACE = List.of(
            "LEA-1234", "29-12-2026 09:41 AM", "Main Boulevard, Gulberg, Lahore");

    public static final List<Template> ALL = List.of(
            new Template(Event.TYPE_IGNITION_ON, "xt_ignition_on", "Engine started (ignition on)",
                    VEHICLE_TIME_PLACE, EXAMPLE_TIME_PLACE,
                    "🟢 *Engine Started*\n\n🚘 Vehicle: *{{1}}*\n🕒 Time: {{2}}\n📍 Location: {{3}}\n\n"
                            + "Your vehicle has just been started. Tap the button below to watch it live. 🚀",
                    "🟢 *انجن اسٹارٹ ہو گیا*\n\n🚘 گاڑی: *{{1}}*\n🕒 وقت: {{2}}\n📍 مقام: {{3}}\n\n"
                            + "آپ کی گاڑی ابھی اسٹارٹ ہوئی ہے۔ لائیو دیکھنے کے لیے نیچے بٹن دبائیں۔ 🚀",
                    true, true),
            new Template(Event.TYPE_IGNITION_OFF, "xt_ignition_off", "Engine stopped (ignition off)",
                    VEHICLE_TIME_PLACE, EXAMPLE_TIME_PLACE,
                    "🔴 *Engine Stopped*\n\n🚘 Vehicle: *{{1}}*\n🕒 Time: {{2}}\n📍 Location: {{3}}\n\n"
                            + "Your vehicle has been switched off and is parked. 🅿️",
                    "🔴 *انجن بند ہو گیا*\n\n🚘 گاڑی: *{{1}}*\n🕒 وقت: {{2}}\n📍 مقام: {{3}}\n\n"
                            + "آپ کی گاڑی بند کر کے کھڑی کر دی گئی ہے۔ 🅿️",
                    true, true),
            new Template(Event.TYPE_DEVICE_OVERSPEED, "xt_overspeed", "Overspeed",
                    List.of("vehicle", "speed", "time", "place"),
                    List.of("LEA-1234", "95", "29-12-2026 09:41 AM", "Motorway M-2 near Sheikhupura"),
                    "⚠️ *Overspeed Alert*\n\n🚘 Vehicle: *{{1}}*\n⚡ Speed: *{{2}} km/h*\n🕒 Time: {{3}}\n"
                            + "📍 Location: {{4}}\n\nPlease ask the driver to slow down. Safety first! 🐢",
                    "⚠️ *تیز رفتاری کا الرٹ*\n\n🚘 گاڑی: *{{1}}*\n⚡ رفتار: *{{2}} کلومیٹر فی گھنٹہ*\n🕒 وقت: {{3}}\n"
                            + "📍 مقام: {{4}}\n\nبراہِ کرم ڈرائیور کو رفتار کم کرنے کا کہیں۔ حفاظت سب سے پہلے! 🐢",
                    true, true),
            new Template(Event.TYPE_GEOFENCE_ENTER, "xt_geofence_enter", "Entered a geofence",
                    List.of("vehicle", "area", "time", "place"),
                    List.of("LEA-1234", "Home", "29-12-2026 09:41 AM", "Main Boulevard, Gulberg, Lahore"),
                    "📥 *Entered an Area*\n\n🚘 Vehicle: *{{1}}*\n🏁 Area: *{{2}}*\n🕒 Time: {{3}}\n📍 Location: {{4}}\n\n"
                            + "Your vehicle has arrived inside this area. ✅",
                    "📥 *علاقے میں داخل*\n\n🚘 گاڑی: *{{1}}*\n🏁 علاقہ: *{{2}}*\n🕒 وقت: {{3}}\n📍 مقام: {{4}}\n\n"
                            + "آپ کی گاڑی اس علاقے میں پہنچ گئی ہے۔ ✅",
                    true, true),
            new Template(Event.TYPE_GEOFENCE_EXIT, "xt_geofence_exit", "Left a geofence",
                    List.of("vehicle", "area", "time", "place"),
                    List.of("LEA-1234", "Home", "29-12-2026 09:41 AM", "Main Boulevard, Gulberg, Lahore"),
                    "📤 *Left an Area*\n\n🚘 Vehicle: *{{1}}*\n🏁 Area: *{{2}}*\n🕒 Time: {{3}}\n📍 Location: {{4}}\n\n"
                            + "Your vehicle has just left this area. 👀",
                    "📤 *علاقے سے باہر*\n\n🚘 گاڑی: *{{1}}*\n🏁 علاقہ: *{{2}}*\n🕒 وقت: {{3}}\n📍 مقام: {{4}}\n\n"
                            + "آپ کی گاڑی ابھی اس علاقے سے باہر نکلی ہے۔ 👀",
                    true, true),
            new Template(Event.TYPE_ALARM, "xt_alarm", "Alarm (SOS, power cut, vibration, AI camera...)",
                    List.of("vehicle", "alarm", "time", "place"),
                    List.of("LEA-1234", "power cut", "29-12-2026 09:41 AM", "Main Boulevard, Gulberg, Lahore"),
                    "🚨 *Alarm Alert*\n\n🚘 Vehicle: *{{1}}*\n⚠️ Alarm: *{{2}}*\n🕒 Time: {{3}}\n📍 Location: {{4}}\n\n"
                            + "Please check on your vehicle right away. 🙏",
                    "🚨 *الارم الرٹ*\n\n🚘 گاڑی: *{{1}}*\n⚠️ الارم: *{{2}}*\n🕒 وقت: {{3}}\n📍 مقام: {{4}}\n\n"
                            + "براہِ کرم فوراً اپنی گاڑی کی خبر لیں۔ 🙏",
                    true, true),
            new Template(Event.TYPE_DEVICE_OFFLINE, "xt_device_offline", "Tracker offline",
                    List.of("vehicle", "last signal", "place"),
                    List.of("LEA-1234", "29-12-2026 09:41 AM", "Main Boulevard, Gulberg, Lahore"),
                    "📴 *Tracker Offline*\n\n🚘 Vehicle: *{{1}}*\n🕒 Last signal: {{2}}\n📍 Last location: {{3}}\n\n"
                            + "The tracker has stopped sending its location. The vehicle may be in a no-signal "
                            + "area or its power may be cut. 🔌",
                    "📴 *ٹریکر آف لائن*\n\n🚘 گاڑی: *{{1}}*\n🕒 آخری سگنل: {{2}}\n📍 آخری مقام: {{3}}\n\n"
                            + "ٹریکر نے لوکیشن بھیجنا بند کر دیا ہے۔ گاڑی سگنل کے بغیر جگہ پر ہو سکتی ہے"
                            + " یا اس کی بجلی کٹ گئی ہو۔ 🔌",
                    true, true),
            new Template(Event.TYPE_DEVICE_ONLINE, "xt_device_online", "Tracker back online",
                    List.of("vehicle", "time", "place"),
                    List.of("LEA-1234", "29-12-2026 09:41 AM", "Main Boulevard, Gulberg, Lahore"),
                    "📶 *Tracker Back Online*\n\n🚘 Vehicle: *{{1}}*\n🕒 Time: {{2}}\n📍 Location: {{3}}\n\n"
                            + "Live tracking has started again. 👍",
                    "📶 *ٹریکر دوبارہ آن لائن*\n\n🚘 گاڑی: *{{1}}*\n🕒 وقت: {{2}}\n📍 مقام: {{3}}\n\n"
                            + "لائیو ٹریکنگ دوبارہ شروع ہو گئی ہے۔ 👍",
                    true, false),
            new Template(Event.TYPE_DEVICE_MOVING, "xt_vehicle_moving", "Vehicle started moving",
                    VEHICLE_TIME_PLACE, EXAMPLE_TIME_PLACE,
                    "🚗 *Vehicle Moving*\n\n🚘 Vehicle: *{{1}}*\n🕒 Time: {{2}}\n📍 Location: {{3}}\n\n"
                            + "Your vehicle has started moving. 🛣️",
                    "🚗 *گاڑی چل پڑی*\n\n🚘 گاڑی: *{{1}}*\n🕒 وقت: {{2}}\n📍 مقام: {{3}}\n\n"
                            + "آپ کی گاڑی چلنا شروع ہو گئی ہے۔ 🛣️",
                    true, false),
            new Template(Event.TYPE_DEVICE_STOPPED, "xt_vehicle_stopped", "Vehicle stopped",
                    VEHICLE_TIME_PLACE, EXAMPLE_TIME_PLACE,
                    "🅿️ *Vehicle Stopped*\n\n🚘 Vehicle: *{{1}}*\n🕒 Time: {{2}}\n📍 Location: {{3}}\n\n"
                            + "Your vehicle has come to a stop. ✋",
                    "🅿️ *گاڑی رک گئی*\n\n🚘 گاڑی: *{{1}}*\n🕒 وقت: {{2}}\n📍 مقام: {{3}}\n\n"
                            + "آپ کی گاڑی رک گئی ہے۔ ✋",
                    true, false),
            new Template(CONNECTED, "xt_alerts_connected", "Alerts connected (test / first message)",
                    List.of("vehicle"), List.of("LEA-1234"),
                    "✅ *WhatsApp Alerts Connected*\n\nAssalam-o-Alaikum! 👋\nAlerts for vehicle *{{1}}* will now "
                            + "come to this number: engine on/off, overspeed, areas and alarms. 🚘\n\n"
                            + "Thank you for choosing {brand}! 💙",
                    "✅ *واٹس ایپ الرٹس شروع*\n\nالسلام علیکم! 👋\nگاڑی *{{1}}* کے الرٹس اب اسی نمبر پر آئیں گے:"
                            + " انجن آن/آف، تیز رفتاری، علاقے اور الارم۔ 🚘\n\n{brand} کا انتخاب کرنے کا شکریہ! 💙",
                    false, true));

    private WaTemplates() {
    }

    public static Template forEvent(String key) {
        return ALL.stream().filter(t -> t.key().equals(key)).findFirst().orElse(null);
    }

    public static Template byName(String name) {
        return ALL.stream().filter(t -> t.name().equals(name)).findFirst().orElse(null);
    }

    /** the request body Meta expects to create (and submit) a template */
    public static Map<String, Object> metaRequest(Template template, String language, String brand) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("type", "BODY");
        body.put("text", template.body(language, brand));
        body.put("example", Map.of("body_text", List.of(template.examples())));
        List<Object> components = new ArrayList<>();
        components.add(body);
        components.add(Map.of("type", "FOOTER", "text", footer(brand)));
        if (template.mapButton()) {
            components.add(Map.of("type", "BUTTONS", "buttons", List.of(Map.of(
                    "type", "URL",
                    "text", "ur".equals(language) ? BUTTON_UR : BUTTON_EN,
                    "url", MAP_URL + "{{1}}",
                    "example", List.of(MAP_URL + MAP_EXAMPLE)))));
        }
        Map<String, Object> request = new LinkedHashMap<>();
        request.put("name", template.name());
        request.put("language", language);
        request.put("category", "UTILITY");
        request.put("components", components);
        return request;
    }

    /** a footer holds at most 60 characters */
    public static String footer(String brand) {
        String text = brand == null || brand.isBlank() ? "XMart Track" : brand.trim();
        return text.length() > 60 ? text.substring(0, 60) : text;
    }

    /** the message as agents see it in Chatwoot: the body with the values put in */
    public static String fill(Template template, String language, String brand, List<String> values) {
        String text = template.body(language, brand);
        for (int i = 0; i < values.size(); i++) {
            text = text.replace("{{" + (i + 1) + "}}", values.get(i));
        }
        return text;
    }

    /**
     * A value Chatwoot and Meta accept: no line breaks or tabs, none of the characters Chatwoot removes
     * (&lt; &gt; " '), at most 1000 characters, and never empty ("-").
     */
    public static String clean(String value) {
        if (value == null) {
            return "-";
        }
        String text = value.replaceAll("[\\r\\n\\t]+", " ").replaceAll("[<>\"']", "").replaceAll(" {2,}", " ").trim();
        if (text.length() > 1000) {
            text = text.substring(0, 1000);
        }
        return text.isEmpty() ? "-" : text;
    }

}
