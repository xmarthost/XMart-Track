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
package org.traccar.road;

import org.traccar.notificators.XmartVoice;

import java.util.HashMap;
import java.util.Map;

/**
 * Every road alert sentence: "ur" polite Urdu (Urdu script), "hi" the same words in Devanagari (for phones without
 * an Urdu voice), "en" simple English. Numbers as figures (the voices read them). Safety tone: belt, speed, slow down.
 * Optional key "title": short title of a visible notification (sent with a Google Maps link).
 */
public final class RoadTexts {

    private RoadTexts() {
    }

    static Map<String, String> of(String ur, String hi, String en) {
        Map<String, String> result = new HashMap<>();
        result.put("ur", ur);
        result.put("hi", hi);
        result.put("en", en);
        return result;
    }

    private static final String BELT_UR = " سِیٹ بیلٹ لگا لیں۔";
    private static final String BELT_HI = " सीट बेल्ट लगा लें।";
    private static final String BELT_EN = " Please wear your seat belt.";

    /** camera ahead; belt = first alert of the trip; note = the last normal alert before going quiet */
    public static Map<String, String> camera(int seconds, boolean belt, boolean note) {
        return of(
                "آگے سیف سٹی کیمرہ ہے، " + seconds + " سیکنڈ میں۔" + (belt ? BELT_UR : "")
                        + (note ? " اس راستے میں کیمرے بہت ہیں؛ اب میں صرف ضروری باتیں بتاؤں گا، جیسے رفتار زیادہ ہو۔"
                        : ""),
                "आगे सेफ़ सिटी कैमरा है, " + seconds + " सेकंड में।" + (belt ? BELT_HI : "")
                        + (note ? " इस रास्ते में कैमरे बहुत हैं;"
                        + " अब मैं सिर्फ़ ज़रूरी बातें बताऊँगा, जैसे रफ़्तार ज़्यादा हो।" : ""),
                "Safe City camera ahead, in " + seconds + " seconds." + (belt ? BELT_EN : "")
                        + (note ? " There are many cameras on this road; from now on I will only tell you important"
                        + " things, like over speed." : ""));
    }

    /** over the limit near a camera (always told) */
    public static Map<String, String> cameraSpeed(int seconds, int actual, int limit) {
        int speed = (int) XmartVoice.spokenSpeed(actual, limit);
        return of(
                "آگے " + seconds + " سیکنڈ میں کیمرہ ہے۔ آپ کی رفتار " + speed + " ہے، یہاں حد " + limit
                        + " ہے۔ اوور اسپیڈ کا چالان ہو سکتا ہے، براہِ مہربانی رفتار کم کر لیں۔",
                "आगे " + seconds + " सेकंड में कैमरा है। आप की रफ़्तार " + speed + " है, यहाँ हद " + limit
                        + " है। ओवर स्पीड का चालान हो सकता है, बराए मेहरबानी रफ़्तार कम कर लें।",
                "Camera ahead in " + seconds + " seconds. Your speed is " + speed + ", the limit here is " + limit
                        + ". You may get an over-speed fine, please slow down.");
    }

    public static Map<String, String> cameraReminder(int actual, int limit) {
        int speed = (int) XmartVoice.spokenSpeed(actual, limit);
        return of(
                "رفتار ابھی بھی " + speed + " ہے، حد " + limit + " ہے۔",
                "रफ़्तार अभी भी " + speed + " है, हद " + limit + " है।",
                "Speed is still " + speed + ", the limit is " + limit + ".");
    }

    public static Map<String, String> cameraSummary(int km, int cameras) {
        return of(
                "اگلے " + km + " کلومیٹر میں " + cameras + " کیمرے ہیں، رفتار کا خیال رکھیں۔",
                "अगले " + km + " किलोमीटर में " + cameras + " कैमरे हैं, रफ़्तार का ख़याल रखें।",
                cameras + " cameras in the next " + km + " kilometres, please mind your speed.");
    }

    public static Map<String, String> roadLimit(int limit, int actual) {
        int speed = (int) XmartVoice.spokenSpeed(actual, limit);
        return of(
                "اس سڑک پر حد " + limit + " ہے، آپ " + speed + " پر ہیں۔ براہِ مہربانی رفتار کم کر لیں۔",
                "इस सड़क पर हद " + limit + " है, आप " + speed + " पर हैं। बराए मेहरबानी रफ़्तार कम कर लें।",
                "The limit on this road is " + limit + ", you are at " + speed + ". Please slow down.");
    }

    /** motorway over speed (plan 2B wording) */
    public static Map<String, String> motorway(int limit, int actual) {
        int speed = (int) XmartVoice.spokenSpeed(actual, limit);
        return of(
                "موٹروے پر حد " + limit + " ہے، آپ " + speed + " پر ہیں۔ موٹروے پولیس کہیں بھی رفتار چیک کر سکتی ہے،"
                        + " چالان سے بچنے کے لیے رفتار کم کر لیں۔",
                "मोटरवे पर हद " + limit + " है, आप " + speed + " पर हैं। मोटरवे पुलिस कहीं भी रफ़्तार चेक कर सकती है,"
                        + " चालान से बचने के लिए रफ़्तार कम कर लें।",
                "The motorway limit is " + limit + ", you are at " + speed + ". Motorway police can check speed"
                        + " anywhere, please slow down.");
    }

    public static Map<String, String> police(int km, long minutesAgo, int limit, boolean motorway) {
        String ago = minutesAgo < 1 ? "" : " (" + minutesAgo;
        return of(
                "آگے تقریباً " + km + " کلومیٹر پر " + (motorway ? "موٹروے پولیس" : "پولیس")
                        + " کی اسپیڈ چیک بتائی گئی ہے" + (ago.isEmpty() ? "" : ago + " منٹ پہلے)") + "۔"
                        + (limit > 0 ? " حد " + limit + " ہے۔" : ""),
                "आगे तक़रीबन " + km + " किलोमीटर पर " + (motorway ? "मोटरवे पुलिस" : "पुलिस")
                        + " की स्पीड चेक बताई गई है" + (ago.isEmpty() ? "" : ago + " मिनट पहले)") + "।"
                        + (limit > 0 ? " हद " + limit + " है।" : ""),
                "A " + (motorway ? "motorway " : "") + "police speed check was reported about " + km + " km ahead"
                        + (ago.isEmpty() ? "" : ago + " minutes ago)") + "."
                        + (limit > 0 ? " The limit is " + limit + "." : ""));
    }

    public static Map<String, String> toll(int minutes, int limit) {
        return of(
                "تقریباً " + minutes + " منٹ بعد ٹول پلازہ ہے، رفتار " + (limit > 0 ? limit + " تک " : "")
                        + "کم کر لیں۔ ایم ٹیگ ہو تو ایم ٹیگ لین رکھیں۔",
                "तक़रीबन " + minutes + " मिनट बाद टोल प्लाज़ा है, रफ़्तार " + (limit > 0 ? limit + " तक " : "")
                        + "कम कर लें। एम टैग हो तो एम टैग लेन रखें।",
                "Toll plaza in about " + minutes + " minutes, please slow down" + (limit > 0 ? " to " + limit : "")
                        + ". Keep to the M-Tag lane if you have M-Tag.");
    }

    public static Map<String, String> slow(int minutes, int limit) {
        return of(
                "تقریباً " + minutes + " منٹ بعد رفتار کی حد " + limit + " ہے، براہِ مہربانی رفتار کم کر لیں۔",
                "तक़रीबन " + minutes + " मिनट बाद रफ़्तार की हद " + limit + " है, बराए मेहरबानी रफ़्तार कम कर लें।",
                "In about " + minutes + " minutes the limit is " + limit + ", please slow down.");
    }

    public static Map<String, String> breaker() {
        return of("آگے اسپیڈ بریکر ہے، رفتار کم کر لیں۔", "आगे स्पीड ब्रेकर है, रफ़्तार कम कर लें।",
                "Speed breaker ahead, please slow down.");
    }

    public static Map<String, String> school() {
        return of("آگے اسکول ہے، براہِ مہربانی آہستہ چلائیں۔", "आगे स्कूल है, बराए मेहरबानी आहिस्ता चलाएँ।",
                "School ahead, please drive slowly.");
    }

    public static Map<String, String> hospital() {
        return of("آگے ہسپتال ہے، آہستہ چلائیں اور ہارن نہ بجائیں۔", "आगे हस्पताल है, आहिस्ता चलाएँ और हॉर्न न बजाएँ।",
                "Hospital ahead, please drive slowly and do not use the horn.");
    }

    public static Map<String, String> railway() {
        return of("آگے ریلوے پھاٹک ہے، رفتار کم کریں اور دونوں طرف دیکھ لیں۔",
                "आगे रेलवे फाटक है, रफ़्तार कम करें और दोनों तरफ़ देख लें।",
                "Railway crossing ahead, slow down and look both ways.");
    }

    public static Map<String, String> danger() {
        return of("آگے خطرناک جگہ ہے، احتیاط سے اور آہستہ چلائیں۔", "आगे ख़तरनाक जगह है, एहतियात से और आहिस्ता चलाएँ।",
                "Dangerous spot ahead, please drive slowly and carefully.");
    }

    /** an admin broadcast area: its own message spoken as it is, else a standard line by type */
    public static Map<String, String> broadcast(String type, String message) {
        if (message != null && !message.isBlank()) {
            String text = message.trim();
            return of("توجہ فرمائیں! " + text, "तवज्जो फ़रमाइए! " + text, "Attention please. " + text);
        }
        return switch (type) {
            case RoadPoint.CLOSURE -> of("توجہ فرمائیں! آگے راستہ بند ہے، براہِ مہربانی دوسرا راستہ لے لیں۔",
                    "तवज्जो फ़रमाइए! आगे रास्ता बंद है, बराए मेहरबानी दूसरा रास्ता ले लें।",
                    "Attention please. The road ahead is closed, please take another road.");
            case RoadPoint.FOG -> of("توجہ فرمائیں! آگے دھند ہے، فوگ لائٹس آن کریں اور رفتار کم رکھیں۔",
                    "तवज्जो फ़रमाइए! आगे धुंध है, फ़ॉग लाइट्स ऑन करें और रफ़्तार कम रखें।",
                    "Attention please. Fog ahead, switch on fog lights and keep the speed low.");
            default -> of("توجہ فرمائیں! آگے خطرہ بتایا گیا ہے، احتیاط سے چلائیں۔",
                    "तवज्जो फ़रमाइए! आगे ख़तरा बताया गया है, एहतियात से चलाएँ।",
                    "Attention please. Danger reported ahead, please drive carefully.");
        };
    }

    public static Map<String, String> newCity(RoadCities.City city) {
        return of(
                city.urdu() + " میں خوش آمدید۔ یہاں سیف سٹی کیمرے ہیں، رفتار کا خیال رکھیں۔",
                city.hi() + " में ख़ुश आमदीद। यहाँ सेफ़ सिटी कैमरे हैं, रफ़्तार का ख़याल रखें।",
                "Welcome to " + city.name() + ". There are Safe City cameras here, please mind your speed.");
    }

    public static Map<String, String> seatBelt() {
        return of("سفر شروع ہو گیا ہے۔ براہِ مہربانی سِیٹ بیلٹ لگا لیں۔",
                "सफ़र शुरू हो गया है। बराए मेहरबानी सीट बेल्ट लगा लें।",
                "Your trip has started. Please wear your seat belt.");
    }

    /** rush ahead; km = 0 for "right ahead"; other = add "take another road if you can" */
    public static Map<String, String> rush(int km, String road, int minutes, boolean other) {
        boolean named = road != null && !road.isBlank();
        String r = named ? XmartVoice.spoken(road, "en") : "";
        return of(
                "آگے" + (km > 0 ? " " + km + " کلومیٹر پر" : "") + (named ? " " + r + " پر" : "")
                        + " رش ہے، تقریباً " + minutes + " منٹ زیادہ لگیں گے۔"
                        + (other ? " ممکن ہو تو دوسرا راستہ لے لیں۔" : ""),
                "आगे" + (km > 0 ? " " + km + " किलोमीटर पर" : "") + (named ? " " + r + " पर" : "")
                        + " रश है, तक़रीबन " + minutes + " मिनट ज़्यादा लगेंगे।"
                        + (other ? " मुमकिन हो तो दूसरा रास्ता ले लें।" : ""),
                "Heavy traffic" + (km > 0 ? " about " + km + " km" : "") + " ahead" + (named ? " on " + r : "")
                        + ", about " + minutes + " extra minutes." + (other ? " If you can, take another road." : ""));
    }

    /** a jam reported by a driver on the road ahead (no traffic numbers) */
    public static Map<String, String> rushReported(int km, String road) {
        boolean named = road != null && !road.isBlank();
        String r = named ? XmartVoice.spoken(road, "en") : "";
        return of(
                "آگے" + (km > 0 ? " تقریباً " + km + " کلومیٹر پر" : "") + (named ? " " + r + " پر" : "")
                        + " رش بتایا گیا ہے۔ ممکن ہو تو دوسرا راستہ لے لیں۔",
                "आगे" + (km > 0 ? " तक़रीबन " + km + " किलोमीटर पर" : "") + (named ? " " + r + " पर" : "")
                        + " रश बताया गया है। मुमकिन हो तो दूसरा रास्ता ले लें।",
                "Heavy traffic was reported" + (km > 0 ? " about " + km + " km" : "") + " ahead"
                        + (named ? " on " + r : "") + ". If you can, take another road.");
    }

    /** other route before the jam: turn left / right at the next junction onto this road */
    public static Map<String, String> route(boolean left, String road, int minutes) {
        boolean named = road != null && !road.isBlank();
        String r = named ? XmartVoice.spoken(road, "en") : "";
        Map<String, String> result = of(
                "اگلے چوک سے " + (left ? "بائیں" : "دائیں") + " مڑ کر " + (named ? r + " پر" : "دوسری سڑک پر")
                        + " جائیں، تقریباً " + minutes + " منٹ بچیں گے۔",
                "अगले चौक से " + (left ? "बाएँ" : "दाएँ") + " मुड़ कर " + (named ? r + " पर" : "दूसरी सड़क पर")
                        + " जाएँ, तक़रीबन " + minutes + " मिनट बचेंगे।",
                "At the next junction turn " + (left ? "left" : "right") + (named ? " onto " + r : "")
                        + ", it saves about " + minutes + " minutes.");
        result.put("title", (named ? r : (left ? "Left" : "Right")) + ": about " + minutes + " minutes faster");
        return result;
    }

    /** rush line and route line in one message (two messages would meet within 15 s) */
    public static Map<String, String> join(Map<String, String> first, Map<String, String> second) {
        Map<String, String> result = of(first.get("ur") + " " + second.get("ur"),
                first.get("hi") + " " + second.get("hi"), first.get("en") + " " + second.get("en"));
        if (second.containsKey("title")) {
            result.put("title", second.get("title"));
        }
        return result;
    }

    public static Map<String, String> usualTrip(String place, int minutes) {
        boolean named = place != null && !place.isBlank();
        String p = named ? XmartVoice.spoken(place, "en") : "";
        return of(
                (named ? p + " کے" : "روز کے") + " راستے پر آج تقریباً " + minutes + " منٹ زیادہ لگیں گے۔",
                (named ? p + " के" : "रोज़ के") + " रास्ते पर आज तक़रीबन " + minutes + " मिनट ज़्यादा लगेंगे।",
                "The road " + (named ? "to " + p : "of your usual trip") + " takes about " + minutes
                        + " extra minutes today.");
    }

    public static Map<String, String> longDrive(int hours) {
        return of(
                "آپ " + hours + " گھنٹے سے گاڑی چلا رہے ہیں، براہِ مہربانی 10 منٹ آرام کر لیں۔",
                "आप " + hours + " घंटे से गाड़ी चला रहे हैं, बराए मेहरबानी 10 मिनट आराम कर लें।",
                "You have been driving for " + hours + " hours, please take a 10 minute break.");
    }

    public static Map<String, String> harsh(boolean braking) {
        return braking
                ? of("اچانک بریک لگی، براہِ مہربانی آرام سے چلائیں۔", "अचानक ब्रेक लगी, बराए मेहरबानी आराम से चलाएँ।",
                        "Sudden braking, please drive calmly.")
                : of("اچانک رفتار بڑھائی گئی، براہِ مہربانی آرام سے چلائیں۔",
                        "अचानक रफ़्तार बढ़ाई गई, बराए मेहरबानी आराम से चलाएँ।",
                        "Sudden speed-up, please drive calmly.");
    }

    // owner features (the vehicle's name helps here: the owner may have several vehicles)

    public static Map<String, String> night(String vehicle, String time) {
        return of(
                "اطلاع: گاڑی، " + XmartVoice.spoken(vehicle, "ur") + "، رات " + time + " بجے چل رہی ہے۔",
                "इत्तिला: गाड़ी, " + XmartVoice.spoken(vehicle, "hi") + ", रात " + time + " बजे चल रही है।",
                "Notice. Vehicle " + XmartVoice.spoken(vehicle, "en") + " is moving at night, at " + time + ".");
    }

    public static Map<String, String> maintenance(String vehicle, int km) {
        return of(
                "اطلاع: گاڑی، " + XmartVoice.spoken(vehicle, "ur") + "، کی مینٹیننس " + km + " کلومیٹر میں ہے۔",
                "इत्तिला: गाड़ी, " + XmartVoice.spoken(vehicle, "hi") + ", की मेंटेनेंस " + km + " किलोमीटर में है।",
                "Notice. Vehicle " + XmartVoice.spoken(vehicle, "en") + ": maintenance is due in " + km + " km.");
    }

    public static Map<String, String> documents(String vehicle, int days) {
        return of(
                "اطلاع: گاڑی، " + XmartVoice.spoken(vehicle, "ur") + "، کے کاغذات کی تاریخ " + days
                        + " دن میں ختم ہو رہی ہے۔",
                "इत्तिला: गाड़ी, " + XmartVoice.spoken(vehicle, "hi") + ", के काग़ज़ात की तारीख़ " + days
                        + " दिन में ख़त्म हो रही है।",
                "Notice. Vehicle " + XmartVoice.spoken(vehicle, "en") + ": a document date ends in " + days + " days.");
    }

    public static Map<String, String> dailySummary(String vehicle, int km, int maxSpeed) {
        return of(
                "آج گاڑی، " + XmartVoice.spoken(vehicle, "ur") + "، " + km + " کلومیٹر چلی، سب سے زیادہ رفتار "
                        + maxSpeed + " تھی۔",
                "आज गाड़ी, " + XmartVoice.spoken(vehicle, "hi") + ", " + km + " किलोमीटर चली, सब से ज़्यादा रफ़्तार "
                        + maxSpeed + " थी।",
                "Today vehicle " + XmartVoice.spoken(vehicle, "en") + " drove " + km + " km, top speed "
                        + maxSpeed + ".");
    }

    /** a sample line of each feature (POST /api/xmart/road/test) */
    public static Map<String, String> sample(RoadFeature feature, String vehicle) {
        return switch (feature) {
            case CAMERA -> camera(40, true, false);
            case CAMERA_SPEED -> cameraSpeed(40, 78, 60);
            case ROAD_LIMIT -> roadLimit(70, 84);
            case MOTORWAY -> motorway(120, 134);
            case POLICE -> police(3, 40, 120, true);
            case RUSH -> rush(3, "Ferozepur Road", 12, false);
            case ROUTE -> route(true, "Jail Road", 8);
            case USUAL_TRIP -> usualTrip("Office", 15);
            case SEAT_BELT -> seatBelt();
            case NEW_CITY -> newCity(new RoadCities.City("Islamabad", "اسلام آباد", new double[0], new double[0]));
            case SCHOOL -> school();
            case BREAKER -> breaker();
            case TOLL -> toll(2, 30);
            case RAILWAY -> railway();
            case DANGER -> danger();
            case FOG -> broadcast(RoadPoint.FOG, null);
            case CLOSURE -> broadcast(RoadPoint.CLOSURE, null);
            case LONG_DRIVE -> longDrive(2);
            case HARSH -> harsh(true);
            case NIGHT -> night(vehicle, "2");
            case MAINTENANCE -> maintenance(vehicle, 500);
            case DOCUMENTS -> documents(vehicle, 10);
            case DAILY_SUMMARY -> dailySummary(vehicle, 54, 92);
        };
    }
}
