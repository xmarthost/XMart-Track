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

import org.traccar.model.Event;
import org.traccar.model.Position;
import org.traccar.model.Server;
import org.traccar.model.User;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * XMart voice alerts: the phone speaks the most important alerts (overspeed with the speed, geofence in / out,
 * engine on / off, alarms) so a driver hears them without looking at the phone.
 * User attribute {@value #KEY_TYPES}: the alert kinds to speak (comma list of {@link #TYPES}); none = off.
 * {@value #KEY_LANGUAGE}: "ur" (default) or "en". The text goes to the app in a separate data-only Firebase
 * message: Urdu script (ur-PK voice), the same words in Devanagari (Hindi voice reads Urdu speech where a phone
 * has no Urdu voice) and English.
 */
public final class XmartVoice {

    public static final String KEY_TYPES = "xm.voice";
    public static final String KEY_LANGUAGE = "xm.voiceLanguage";
    /** the phone voice chosen on the Voice Alerts screen (Android voice name), empty = the phone's default */
    public static final String KEY_VOICE = "xm.voiceName";

    public static final List<String> TYPES = List.of(
            "overspeed", "geofenceEnter", "geofenceExit", "ignitionOn", "ignitionOff", "alarm");

    private XmartVoice() {
    }

    static String kindOf(Event event) {
        return switch (event.getType()) {
            case Event.TYPE_DEVICE_OVERSPEED -> "overspeed";
            case Event.TYPE_GEOFENCE_ENTER -> "geofenceEnter";
            case Event.TYPE_GEOFENCE_EXIT -> "geofenceExit";
            case Event.TYPE_IGNITION_ON -> "ignitionOn";
            case Event.TYPE_IGNITION_OFF -> "ignitionOff";
            case Event.TYPE_ALARM -> "alarm";
            case Event.TYPE_DEVICE_OFFLINE -> "offline";
            default -> null;
        };
    }

    /** every type spoken when the administrator chose nothing (all on, new accounts too) */
    public static final String ALL = "overspeed,geofenceEnter,geofenceExit,ignitionOn,ignitionOff,alarm,offline";

    public static boolean isVoiceEvent(Event event) {
        return event != null && kindOf(event) != null;
    }

    /** server switch: voice alerts off for every account */
    public static final String KEY_SERVER_OFF = "xm.voice.off";
    /** server default: the alerts spoken for accounts that did not choose their own */
    public static final String KEY_SERVER_DEFAULT = "xm.voice.default";
    /** an account's own choice "no voice alerts" */
    public static final String NONE = "none";

    public static boolean wanted(Server server, User user, Event event) {
        String kind = event != null ? kindOf(event) : null;
        if (user == null || kind == null) {
            return false;
        }
        if (server != null && server.getBoolean(KEY_SERVER_OFF)) {
            return false;
        }
        String types = user.hasAttribute(KEY_TYPES) ? user.getString(KEY_TYPES)
                : server != null && server.hasAttribute(KEY_SERVER_DEFAULT) ? server.getString(KEY_SERVER_DEFAULT)
                : ALL;
        return types != null && Set.of(types.split("[, ]+")).contains(kind);
    }

    /**
     * Language and phone voice: the account's own, else the administrator's for everyone (server attributes
     * xm.voice.language / xm.voice.name), so customers need not choose anything.
     */
    public static String setting(Server server, User user, String key) {
        String own = user != null ? user.getString(key) : null;
        if (own != null && !own.isEmpty()) {
            return own;
        }
        String serverKey = KEY_LANGUAGE.equals(key) ? "xm.voice.language" : "xm.voice.name";
        return server != null ? server.getString(serverKey) : null;
    }

    private static final String[] LETTERS_UR = {
        "اے", "بی", "سی", "ڈی", "ای", "ایف", "جی", "ایچ", "آئی", "جے", "کے", "ایل", "ایم",
        "این", "او", "پی", "کیو", "آر", "ایس", "ٹی", "یو", "وی", "ڈبلیو", "ایکس", "وائی", "زیڈ"};
    private static final String[] LETTERS_HI = {
        "ए", "बी", "सी", "डी", "ई", "एफ़", "जी", "एच", "आई", "जे", "के", "एल", "एम",
        "एन", "ओ", "पी", "क्यू", "आर", "एस", "टी", "यू", "वी", "डबल्यू", "एक्स", "वाई", "ज़ेड"};

    private static final String[] DIGITS_UR = {"صفر", "ایک", "دو", "تین", "چار", "پانچ", "چھ", "سات", "آٹھ", "نو"};
    private static final String[] DIGITS_HI = {"शून्य", "एक", "दो", "तीन", "चार", "पाँच", "छह", "सात", "आठ", "नौ"};
    private static final String[] DIGITS_EN = {
        "zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"};

    /** "19961" is said digit by digit ("ایک نو نو چھ ایک"), never as nineteen thousand nine hundred... */
    private static String digits(String token, String language) {
        String[] words = switch (language) {
            case "ur" -> DIGITS_UR;
            case "hi" -> DIGITS_HI;
            default -> DIGITS_EN;
        };
        StringBuilder result = new StringBuilder();
        for (char c : token.toCharArray()) {
            if (result.length() > 0) {
                result.append(' ');
            }
            result.append(words[c - '0']);
        }
        return result.toString();
    }

    private static String letters(String token, String language) {
        StringBuilder result = new StringBuilder();
        for (char c : token.toUpperCase(Locale.ROOT).toCharArray()) {
            if (result.length() > 0) {
                result.append(' ');
            }
            int index = c - 'A';
            result.append(switch (language) {
                case "ur" -> LETTERS_UR[index];
                case "hi" -> LETTERS_HI[index];
                default -> String.valueOf(c);
            });
        }
        return result.toString();
    }

    /**
     * A vehicle number as people say it: letters one by one, every number digit by digit (no thousands or
     * hundreds), and a short pause only where the name has a dash or space: "LEA-19-961" is "L E A, 1 9, 9 6 1",
     * "LEA 19961" is "L E A, 1 9 9 6 1". Names without a number ("Office Car") stay as they are.
     */
    public static String spoken(String name, String language) {
        if (name == null || name.isBlank()) {
            return "";
        }
        if (!name.matches(".*\\d.*")) {
            return name.trim().replaceAll("[-_/#]+", " ").replaceAll("\\s+", " ");
        }
        String pause = "ur".equals(language) ? "، " : ", ";
        List<String> groups = new ArrayList<>();
        String spaced = name.replaceAll("[-_/.#,:]+", " ")
                .replaceAll("(?<=[A-Za-z])(?=\\d)|(?<=\\d)(?=[A-Za-z])", " ").trim();
        for (String token : spaced.split("\\s+")) {
            if (token.matches("[A-Za-z]{1,4}")) {
                groups.add(letters(token, language));
            } else if (token.matches("\\d+")) {
                groups.add(digits(token, language));
            } else if (!token.isEmpty()) {
                groups.add(token);
            }
        }
        return String.join(pause, groups);
    }

    private record AlarmWords(String ur, String hi, String en) { }

    private static final Map<String, AlarmWords> ALARMS = Map.ofEntries(
            Map.entry(Position.ALARM_SOS,
                    new AlarmWords("ایمرجنسی ایس او ایس", "इमरजेंसी एस ओ एस", "emergency SOS")),
            Map.entry(Position.ALARM_VIBRATION, new AlarmWords("جھٹکے", "झटके", "vibration")),
            Map.entry(Position.ALARM_POWER_CUT, new AlarmWords("بجلی کٹنے", "बिजली कटने", "power cut")),
            Map.entry(Position.ALARM_MOVEMENT,
                    new AlarmWords("انجن بند حالت میں حرکت", "इंजन बंद हालत में हरकत",
                            "moving while the engine is off")),
            Map.entry(Position.ALARM_LOW_BATTERY, new AlarmWords("کم بیٹری", "कम बैटरी", "low battery")),
            Map.entry(Position.ALARM_TAMPERING, new AlarmWords("چھیڑ چھاڑ", "छेड़छाड़", "tampering")),
            Map.entry(Position.ALARM_ACCIDENT, new AlarmWords("حادثے", "हादसे", "accident")),
            Map.entry(Position.ALARM_FATIGUE_DRIVING,
                    new AlarmWords("ڈرائیور کی تھکاوٹ", "ड्राइवर की थकावट", "tired driver")));

    private static final AlarmWords ANY_ALARM = new AlarmWords("خطرے", "ख़तरे", "danger");

    /** ur, hi and en text for this alert (announcement style); null when it is not spoken. */
    public static Map<String, String> texts(Event event, String vehicle, Position position, String geofence) {
        String kind = kindOf(event);
        if (kind == null) {
            return null;
        }
        double knots = position != null ? position.getSpeed() : event.getDouble("speed");
        return texts(kind, vehicle, Math.round(knots * 1.852),
                Math.round(event.getDouble(Position.KEY_SPEED_LIMIT) * 1.852), geofence,
                event.getString(Position.KEY_ALARM));
    }

    /** the Urdu test sentence for the Voice Alerts screen (online voices) */
    public static String sample(String type, String vehicle) {
        String kind = type == null || type.isEmpty() ? "overspeed" : type;
        return texts(kind, vehicle, 95, 80, "Home", Position.ALARM_POWER_CUT).get("ur");
    }

    static Map<String, String> texts(
            String kind, String vehicle, long speed, long limit, String geofence, String alarm) {
        String ur = spoken(vehicle, "ur");
        String hi = spoken(vehicle, "hi");
        String en = spoken(vehicle, "en");
        boolean hasPlace = geofence != null && !geofence.isBlank();
        Map<String, String> result = new HashMap<>();
        switch (kind) {
            case "overspeed" -> {
                result.put("ur", String.format(Locale.US,
                        "توجہ فرمائیں! گاڑی، %s، ابھی %d کلومیٹر فی گھنٹہ کی رفتار سے چل رہی ہے%s۔"
                        + " براہِ کرم رفتار کم کیجیے۔", ur, speed,
                        limit > 0 ? String.format(Locale.US, "، جبکہ مقررہ حد %d کلومیٹر فی گھنٹہ ہے", limit) : ""));
                result.put("hi", String.format(Locale.US,
                        "तवज्जो फ़रमाइए! गाड़ी, %s, इस वक़्त %d किलोमीटर फ़ी घंटा की रफ़्तार से चल रही है%s।"
                        + " बराए करम रफ़्तार कम कीजिए।", hi, speed,
                        limit > 0 ? String.format(Locale.US, ", जबकि मुक़र्ररा हद %d किलोमीटर फ़ी घंटा है", limit)
                                : ""));
                result.put("en", String.format(Locale.US,
                        "Attention please. Vehicle, %s, is now driving at %d kilometres per hour%s. Please slow down.",
                        en, speed, limit > 0 ? String.format(Locale.US, ", while the limit is %d", limit) : ""));
            }
            case "geofenceEnter" -> {
                result.put("ur", "توجہ فرمائیں! گاڑی، " + ur + "، "
                        + "جیو فینس" + (hasPlace ? "، " + spoken(geofence, "ur") + "،" : "")
                        + " میں داخل ہو چکی ہے۔");
                result.put("hi", "तवज्जो फ़रमाइए! गाड़ी, " + hi + ", "
                        + "जियो फ़ेंस" + (hasPlace ? ", " + spoken(geofence, "hi") + "," : "")
                        + " में दाख़िल हो चुकी है।");
                result.put("en", "Attention please. Vehicle " + en + " has entered the geofence"
                        + (hasPlace ? ", " + spoken(geofence, "en") : "") + ".");
            }
            case "geofenceExit" -> {
                result.put("ur", "توجہ فرمائیں! گاڑی، " + ur + "، "
                        + "جیو فینس" + (hasPlace ? "، " + spoken(geofence, "ur") + "،" : "")
                        + " سے باہر نکل چکی ہے۔");
                result.put("hi", "तवज्जो फ़रमाइए! गाड़ी, " + hi + ", "
                        + "जियो फ़ेंस" + (hasPlace ? ", " + spoken(geofence, "hi") + "," : "")
                        + " से बाहर निकल चुकी है।");
                result.put("en", "Attention please. Vehicle " + en + " has left the geofence"
                        + (hasPlace ? ", " + spoken(geofence, "en") : "") + ".");
            }
            case "ignitionOn" -> {
                result.put("ur", "اطلاع: گاڑی، " + ur + "، کا انجن اسٹارٹ کر دیا گیا ہے۔");
                result.put("hi", "इत्तिला: गाड़ी, " + hi + ", का इंजन स्टार्ट कर दिया गया है।");
                result.put("en", "Notice. Vehicle " + en + ": the engine has been started.");
            }
            case "ignitionOff" -> {
                result.put("ur", "اطلاع: گاڑی، " + ur + "، کا انجن بند کر دیا گیا ہے۔");
                result.put("hi", "इत्तिला: गाड़ी, " + hi + ", का इंजन बंद कर दिया गया है।");
                result.put("en", "Notice. Vehicle " + en + ": the engine has been switched off.");
            }
            case "offline" -> {
                result.put("ur", "اطلاع: گاڑی، " + ur + "، کا رابطہ منقطع ہو گیا ہے۔ ٹریکر آف لائن ہے۔");
                result.put("hi", "इत्तिला: गाड़ी, " + hi + ", का राब्ता मुनक़ते हो गया है। ट्रैकर ऑफ़लाइन है।");
                result.put("en", "Notice. Vehicle " + en + " has gone offline.");
            }
            default -> {
                AlarmWords words = ALARMS.getOrDefault(alarm, ANY_ALARM);
                result.put("ur", "خبردار! گاڑی، " + ur + "، سے " + words.ur()
                        + " کا الارم موصول ہوا ہے۔ براہِ کرم فوری توجہ دیجیے۔");
                result.put("hi", "ख़बरदार! गाड़ी, " + hi + ", से " + words.hi()
                        + " का अलार्म मौसूल हुआ है। बराए करम फ़ौरन तवज्जो दीजिए।");
                result.put("en", "Warning! Vehicle " + en + " reports a " + words.en()
                        + " alarm. Please check at once.");
            }
        }
        return result;
    }

}
