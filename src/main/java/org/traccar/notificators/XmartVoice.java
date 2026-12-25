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
import org.traccar.model.User;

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
            default -> null;
        };
    }

    public static boolean wanted(User user, Event event) {
        String kind = event != null ? kindOf(event) : null;
        if (user == null || kind == null) {
            return false;
        }
        String types = user.getString(KEY_TYPES);
        return types != null && Set.of(types.split("[, ]+")).contains(kind);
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

    /** ur, hi and en text for this alert; null when it is not spoken. */
    public static Map<String, String> texts(Event event, String vehicle, Position position, String geofence) {
        String kind = kindOf(event);
        if (kind == null) {
            return null;
        }
        String name = vehicle != null ? vehicle : "";
        String place = geofence != null && !geofence.isBlank() ? geofence : null;
        Map<String, String> result = new HashMap<>();
        switch (kind) {
            case "overspeed" -> {
                double knots = position != null ? position.getSpeed() : event.getDouble("speed");
                long speed = Math.round(knots * 1.852);
                double limitKnots = event.getDouble(Position.KEY_SPEED_LIMIT);
                long limit = Math.round(limitKnots * 1.852);
                result.put("ur", String.format(Locale.US,
                        "محترم صارف، آپ کی گاڑی %s کی رفتار %d کلومیٹر فی گھنٹہ ہے،%s براہ کرم رفتار کم کریں۔",
                        name, speed,
                        limit > 0 ? String.format(Locale.US, " جو مقررہ حد %d سے زیادہ ہے۔", limit) : ""));
                result.put("hi", String.format(Locale.US,
                        "मोहतरम सारिफ़, आपकी गाड़ी %s की रफ़्तार %d किलोमीटर फ़ी घंटा है,%s बराए करम रफ़्तार कम करें।",
                        name, speed,
                        limit > 0 ? String.format(Locale.US, " जो मुक़र्ररा हद %d से ज़्यादा है।", limit) : ""));
                result.put("en", String.format(Locale.US,
                        "Attention. Vehicle %s is driving at %d kilometres per hour%s. Please slow down.",
                        name, speed, limit > 0 ? String.format(Locale.US, ", above the limit of %d", limit) : ""));
            }
            case "geofenceEnter" -> {
                result.put("ur", "توجہ فرمائیں، گاڑی " + name + " "
                        + (place != null ? place + " میں" : "مقررہ علاقے میں") + " داخل ہو گئی ہے۔");
                result.put("hi", "तवज्जो फ़रमाएं, गाड़ी " + name + " "
                        + (place != null ? place + " में" : "मुक़र्ररा इलाक़े में") + " दाख़िल हो गई है।");
                result.put("en", "Attention. Vehicle " + name + " has entered "
                        + (place != null ? place : "the geofence") + ".");
            }
            case "geofenceExit" -> {
                result.put("ur", "توجہ فرمائیں، گاڑی " + name + " "
                        + (place != null ? place : "مقررہ علاقے") + " سے باہر نکل گئی ہے۔");
                result.put("hi", "तवज्जो फ़रमाएं, गाड़ी " + name + " "
                        + (place != null ? place : "मुक़र्ररा इलाक़े") + " से बाहर निकल गई है।");
                result.put("en", "Attention. Vehicle " + name + " has left "
                        + (place != null ? place : "the geofence") + ".");
            }
            case "ignitionOn" -> {
                result.put("ur", "گاڑی " + name + " کا انجن اسٹارٹ ہو گیا ہے۔");
                result.put("hi", "गाड़ी " + name + " का इंजन स्टार्ट हो गया है।");
                result.put("en", "Vehicle " + name + ": engine started.");
            }
            case "ignitionOff" -> {
                result.put("ur", "گاڑی " + name + " کا انجن بند ہو گیا ہے۔");
                result.put("hi", "गाड़ी " + name + " का इंजन बंद हो गया है।");
                result.put("en", "Vehicle " + name + ": engine stopped.");
            }
            default -> {
                AlarmWords words = ALARMS.getOrDefault(event.getString(Position.KEY_ALARM), ANY_ALARM);
                result.put("ur", "خبردار! گاڑی " + name + " پر " + words.ur() + " کا الارم آیا ہے۔");
                result.put("hi", "ख़बरदार! गाड़ी " + name + " पर " + words.hi() + " का अलार्म आया है।");
                result.put("en", "Warning! Vehicle " + name + ": " + words.en() + " alarm.");
            }
        }
        return result;
    }

}
