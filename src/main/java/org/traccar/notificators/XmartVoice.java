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
import java.util.HashSet;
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
    /** alert length: "short" (just what happened, e.g. "Ignition on") or "medium" (default, full sentence) */
    public static final String KEY_STYLE = "xm.voiceStyle";
    public static final String SHORT = "short";

    /** the account's own length, else the administrator's for everyone (server xm.voice.style), else medium */
    public static boolean shortStyle(Server server, User user) {
        return SHORT.equals(setting(server, user, KEY_STYLE));
    }

    /** the text to speak in this language: the short one when the account chose short and there is one */
    public static String pick(Map<String, String> texts, String language, boolean shortStyle) {
        String brief = shortStyle ? texts.get(language + ".short") : null;
        return brief != null ? brief : texts.get(language);
    }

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
        String serverKey = KEY_LANGUAGE.equals(key) ? "xm.voice.language"
                : KEY_STYLE.equals(key) ? "xm.voice.style" : "xm.voice.name";
        return server != null ? server.getString(serverKey) : null;
    }

    private static final String[] LETTERS_UR = {
        "اے", "بی", "سی", "ڈی", "اِی", "ایف", "جی", "ایچ", "آئی", "جے", "کے", "ایل", "ایم",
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
            List<String> words = new ArrayList<>();
            for (String token : name.trim().replaceAll("[-_/#]+", " ").split("\\s+")) {
                String word = word(token, language);
                // short capital codes (DHA, GT) are spelled; other words stay as they are
                words.add(word != null ? word : token.matches("[A-Z]{2,4}") ? letters(token, language) : token);
            }
            return String.join(" ", words);
        }
        String pause = "ur".equals(language) ? "، " : ", ";
        List<String> groups = new ArrayList<>();
        String spaced = name.replaceAll("[-_/.#,:]+", " ")
                .replaceAll("(?<=[A-Za-z])(?=\\d)|(?<=\\d)(?=[A-Za-z])", " ").trim();
        for (String token : spaced.split("\\s+")) {
            String word = word(token, language);
            if (word != null) {
                groups.add(word);
            } else if (token.matches("[A-Za-z]{1,4}")) {
                groups.add(letters(token, language));
            } else if (token.matches("\\d+")) {
                groups.add(digits(token, language));
            } else if (!token.isEmpty()) {
                groups.add(token);
            }
        }
        return String.join(pause, groups);
    }

    /** common English words in geofence / vehicle names, said as words (not spelled: "AREA" is not "A R E A") */
    private static final Map<String, String[]> WORDS = Map.ofEntries(
            Map.entry("area", new String[] {"ایریا", "एरिया"}),
            Map.entry("home", new String[] {"ہوم", "होम"}),
            Map.entry("house", new String[] {"ہاؤس", "हाउस"}),
            Map.entry("office", new String[] {"آفس", "ऑफ़िस"}),
            Map.entry("zone", new String[] {"زون", "ज़ोन"}),
            Map.entry("road", new String[] {"روڈ", "रोड"}),
            Map.entry("town", new String[] {"ٹاؤن", "टाउन"}),
            Map.entry("city", new String[] {"سٹی", "सिटी"}),
            Map.entry("park", new String[] {"پارک", "पार्क"}),
            Map.entry("parking", new String[] {"پارکنگ", "पार्किंग"}),
            Map.entry("school", new String[] {"سکول", "स्कूल"}),
            Map.entry("shop", new String[] {"شاپ", "शॉप"}),
            Map.entry("factory", new String[] {"فیکٹری", "फ़ैक्टरी"}),
            Map.entry("market", new String[] {"مارکیٹ", "मार्केट"}),
            Map.entry("gate", new String[] {"گیٹ", "गेट"}),
            Map.entry("block", new String[] {"بلاک", "ब्लॉक"}),
            Map.entry("phase", new String[] {"فیز", "फ़ेज़"}),
            Map.entry("sector", new String[] {"سیکٹر", "सेक्टर"}),
            Map.entry("society", new String[] {"سوسائٹی", "सोसाइटी"}),
            Map.entry("colony", new String[] {"کالونی", "कॉलोनी"}),
            Map.entry("garden", new String[] {"گارڈن", "गार्डन"}),
            Map.entry("chowk", new String[] {"چوک", "चौक"}),
            Map.entry("bazar", new String[] {"بازار", "बाज़ार"}),
            Map.entry("bazaar", new String[] {"بازار", "बाज़ार"}),
            Map.entry("mall", new String[] {"مال", "मॉल"}),
            Map.entry("plaza", new String[] {"پلازہ", "प्लाज़ा"}),
            Map.entry("hospital", new String[] {"ہسپتال", "हस्पताल"}),
            Map.entry("site", new String[] {"سائٹ", "साइट"}),
            Map.entry("branch", new String[] {"برانچ", "ब्रांच"}),
            Map.entry("main", new String[] {"مین", "मेन"}),
            Map.entry("new", new String[] {"نیو", "न्यू"}),
            Map.entry("old", new String[] {"اولڈ", "ओल्ड"}),
            Map.entry("depot", new String[] {"ڈپو", "डिपो"}),
            Map.entry("car", new String[] {"کار", "कार"}),
            Map.entry("van", new String[] {"وین", "वैन"}),
            Map.entry("bike", new String[] {"بائیک", "बाइक"}),
            Map.entry("truck", new String[] {"ٹرک", "ट्रक"}));

    private static String word(String token, String language) {
        String[] words = WORDS.get(token.toLowerCase(Locale.ROOT));
        if (words == null) {
            return null;
        }
        return switch (language) {
            case "ur" -> words[0];
            case "hi" -> words[1];
            default -> token;
        };
    }

    /**
     * The geofence name without the vehicle's own number ("LEA 19961 Area" for LEA-19961 is just "Area"), so the
     * number is not said twice. Null when nothing is left.
     */
    static String placeWithoutVehicle(String geofence, String vehicle) {
        if (geofence == null || geofence.isBlank()) {
            return null;
        }
        String spacedPlace = geofence.replaceAll("[-_/.#,:]+", " ")
                .replaceAll("(?<=[A-Za-z])(?=\\d)|(?<=\\d)(?=[A-Za-z])", " ").trim();
        if (vehicle != null && vehicle.matches(".*\\d{3,}.*")) {
            Set<String> own = new HashSet<>();
            String digits = null;
            for (String token : vehicle.replaceAll("[-_/.#,:]+", " ")
                    .replaceAll("(?<=[A-Za-z])(?=\\d)|(?<=\\d)(?=[A-Za-z])", " ").trim().split("\\s+")) {
                own.add(token.toUpperCase(Locale.ROOT));
                if (token.matches("\\d{3,}") && (digits == null || token.length() > digits.length())) {
                    digits = token;
                }
            }
            boolean hasNumber = digits != null && geofence.replaceAll("[^0-9]", "").contains(digits);
            if (hasNumber) {
                List<String> left = new ArrayList<>();
                for (String token : spacedPlace.split("\\s+")) {
                    String upper = token.toUpperCase(Locale.ROOT);
                    if (!own.contains(upper) && !(token.matches("\\d+") && digits.contains(token))) {
                        left.add(token);
                    }
                }
                spacedPlace = String.join(" ", left);
            }
        }
        return spacedPlace.isBlank() ? null : spacedPlace;
    }

    /**
     * The speed said in an alert: to the nearest 5 km/h (87 -> 85, 88 -> 90), so the same sentence and its saved
     * AI sound serve every vehicle at about that speed; never at or under the limit (82 with limit 80 -> 85).
     */
    public static long spokenSpeed(long speed, long limit) {
        if (speed <= 0) {
            return speed;
        }
        long rounded = Math.round(speed / 5.0) * 5;
        if (limit > 0 && speed > limit && rounded <= limit) {
            rounded = (limit / 5 + 1) * 5;
        }
        return rounded;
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
            Map.entry(Position.ALARM_BRAKING,
                    new AlarmWords("اچانک سخت بریک", "अचानक सख़्त ब्रेक", "harsh braking")),
            Map.entry(Position.ALARM_FATIGUE_DRIVING,
                    new AlarmWords("ڈرائیور کی تھکاوٹ", "ड्राइवर की थकावट", "tired driver")));

    private static final AlarmWords ANY_ALARM = new AlarmWords("خطرے", "ख़तरे", "danger");

    /** the alarm's name in words ("ur", "hi" or "en"), e.g. "power cut"; any other alarm is "danger" */
    public static String alarmName(String alarm, String lang) {
        // an immutable map throws on a null key: events without an alarm (ignition, geofence...) have none
        AlarmWords words = alarm != null ? ALARMS.getOrDefault(alarm, ANY_ALARM) : ANY_ALARM;
        return switch (lang) {
            case "ur" -> words.ur();
            case "hi" -> words.hi();
            default -> words.en();
        };
    }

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
        return sample(type, vehicle, false);
    }

    public static String sample(String type, String vehicle, boolean shortStyle) {
        String kind = type == null || type.isEmpty() ? "overspeed" : type;
        return pick(texts(kind, vehicle, 95, 80, "Home", Position.ALARM_POWER_CUT), "ur", shortStyle);
    }

    /** the short form of an alert: keys "ur.short", "hi.short", "en.short" */
    public static void brief(Map<String, String> result, String ur, String hi, String en) {
        result.put("ur.short", ur);
        result.put("hi.short", hi);
        result.put("en.short", en);
    }

    static Map<String, String> texts(
            String kind, String vehicle, long actualSpeed, long limit, String geofence, String alarm) {
        String ur = spoken(vehicle, "ur");
        String hi = spoken(vehicle, "hi");
        String en = spoken(vehicle, "en");
        String place = placeWithoutVehicle(geofence, vehicle);
        boolean hasPlace = place != null;
        long speed = spokenSpeed(actualSpeed, limit);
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
                brief(result, "اوور اسپیڈ، " + speed + (limit > 0 ? "، حد " + limit : "") + "۔",
                        "ओवर स्पीड, " + speed + (limit > 0 ? ", हद " + limit : "") + "।",
                        "Over speed, " + speed + (limit > 0 ? ", limit " + limit : "") + ".");
            }
            case "geofenceEnter" -> {
                result.put("ur", "توجہ فرمائیں! گاڑی، " + ur + "، "
                        + "جیو فینس" + (hasPlace ? " " + spoken(place, "ur") : "")
                        + " میں داخل ہو چکی ہے۔");
                result.put("hi", "तवज्जो फ़रमाइए! गाड़ी, " + hi + ", "
                        + "जियो फ़ेंस" + (hasPlace ? " " + spoken(place, "hi") : "")
                        + " में दाख़िल हो चुकी है।");
                result.put("en", "Attention please. Vehicle " + en + " has entered the geofence"
                        + (hasPlace ? " " + spoken(place, "en") : "") + ".");
                brief(result, "جیو فینس" + (hasPlace ? " " + spoken(place, "ur") : "") + " میں داخل۔",
                        "जियो फ़ेंस" + (hasPlace ? " " + spoken(place, "hi") : "") + " में दाख़िल।",
                        "Geofence" + (hasPlace ? " " + spoken(place, "en") : "") + " entered.");
            }
            case "geofenceExit" -> {
                result.put("ur", "توجہ فرمائیں! گاڑی، " + ur + "، "
                        + "جیو فینس" + (hasPlace ? " " + spoken(place, "ur") : "")
                        + " سے باہر نکل چکی ہے۔");
                result.put("hi", "तवज्जो फ़रमाइए! गाड़ी, " + hi + ", "
                        + "जियो फ़ेंस" + (hasPlace ? " " + spoken(place, "hi") : "")
                        + " से बाहर निकल चुकी है।");
                result.put("en", "Attention please. Vehicle " + en + " has left the geofence"
                        + (hasPlace ? " " + spoken(place, "en") : "") + ".");
                brief(result, "جیو فینس" + (hasPlace ? " " + spoken(place, "ur") : "") + " سے باہر۔",
                        "जियो फ़ेंस" + (hasPlace ? " " + spoken(place, "hi") : "") + " से बाहर।",
                        "Geofence" + (hasPlace ? " " + spoken(place, "en") : "") + " left.");
            }
            case "ignitionOn" -> {
                result.put("ur", "اطلاع: گاڑی، " + ur + "، کا انجن اسٹارٹ کر دیا گیا ہے۔");
                result.put("hi", "इत्तिला: गाड़ी, " + hi + ", का इंजन स्टार्ट कर दिया गया है।");
                result.put("en", "Notice. Vehicle " + en + ": the engine has been started.");
                brief(result, "اگنیشن آن۔", "इग्निशन ऑन।", "Ignition on.");
            }
            case "ignitionOff" -> {
                result.put("ur", "اطلاع: گاڑی، " + ur + "، کا انجن بند کر دیا گیا ہے۔");
                result.put("hi", "इत्तिला: गाड़ी, " + hi + ", का इंजन बंद कर दिया गया है।");
                result.put("en", "Notice. Vehicle " + en + ": the engine has been switched off.");
                brief(result, "اگنیشن آف۔", "इग्निशन ऑफ़।", "Ignition off.");
            }
            case "offline" -> {
                result.put("ur", "اطلاع: گاڑی، " + ur + "، کا رابطہ منقطع ہو گیا ہے۔ ٹریکر آف لائن ہے۔");
                result.put("hi", "इत्तिला: गाड़ी, " + hi + ", का राब्ता मुनक़ते हो गया है। ट्रैकर ऑफ़लाइन है।");
                result.put("en", "Notice. Vehicle " + en + " has gone offline.");
                brief(result, "ٹریکر آف لائن۔", "ट्रैकर ऑफ़लाइन।", "Tracker offline.");
            }
            default -> {
                // an immutable map throws on a null key: events without an alarm (ignition, geofence...) have none
                AlarmWords words = alarm != null ? ALARMS.getOrDefault(alarm, ANY_ALARM) : ANY_ALARM;
                result.put("ur", "خبردار! گاڑی، " + ur + "، سے " + words.ur()
                        + " کا الارم موصول ہوا ہے۔ براہِ کرم فوری توجہ دیجیے۔");
                result.put("hi", "ख़बरदार! गाड़ी, " + hi + ", से " + words.hi()
                        + " का अलार्म मौसूल हुआ है। बराए करम फ़ौरन तवज्जो दीजिए।");
                result.put("en", "Warning! Vehicle " + en + " reports a " + words.en()
                        + " alarm. Please check at once.");
                brief(result, words.ur() + " کا الارم!", words.hi() + " का अलार्म!", words.en() + " alarm!");
            }
        }
        return result;
    }

}
