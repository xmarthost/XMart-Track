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
package org.traccar.api.resource;

import com.fasterxml.jackson.core.type.TypeReference;
import org.traccar.api.BaseResource;
import org.traccar.model.Device;
import org.traccar.road.RoadAlertEngine;
import org.traccar.road.RoadFeature;
import org.traccar.road.RoadLimitRule;
import org.traccar.road.RoadPoint;
import org.traccar.road.RoadSettings;
import org.traccar.road.RoadStore;
import org.traccar.road.RoadStoreFiles;
import org.traccar.road.RoadTraffic;
import org.traccar.road.RoadVoice;

import jakarta.inject.Inject;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.NotFoundException;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.PUT;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.WebApplicationException;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** Road alerts (docs/ROAD-ALERTS-CONTRACT.md): points, photos, user reports, speed table, settings, data versions. */
@Path("xmart/road")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class XmartRoadResource extends BaseResource {

    static final int MAX_PHOTO = 3 * 1024 * 1024;
    static final int MAX_CSV = 5 * 1024 * 1024;
    static final Set<String> REPORT_TYPES = Set.of(RoadPoint.POLICE, RoadPoint.CAMERA, RoadPoint.DANGER, RoadStore.JAM);
    static final Set<String> BROADCAST_TYPES = Set.of(RoadPoint.CLOSURE, RoadPoint.FOG, RoadPoint.DANGER);

    private static final TypeReference<List<RoadLimitRule>> LIMITS = new TypeReference<>() {
    };

    @Inject
    private RoadStore store;

    @Inject
    private RoadTraffic traffic;

    @Inject
    private RoadVoice roadVoice;

    @Inject
    private RoadAlertEngine engine;

    // ---- helpers ----

    static double[] parseBox(String bbox) {
        if (bbox == null || bbox.isBlank()) {
            return null;
        }
        String[] parts = bbox.split(",");
        if (parts.length != 4) {
            throw new IllegalArgumentException("bbox must be S,N,W,E");
        }
        double[] result = new double[4];
        for (int i = 0; i < 4; i++) {
            result[i] = Double.parseDouble(parts[i].trim());
        }
        return result;
    }

    static boolean inBox(RoadPoint point, double[] box) {
        return box == null || point.getLatitude() >= box[0] && point.getLatitude() <= box[1]
                && point.getLongitude() >= box[2] && point.getLongitude() <= box[3];
    }

    static void checkPlace(double latitude, double longitude) {
        if (!Double.isFinite(latitude) || !Double.isFinite(longitude) || Math.abs(latitude) > 90
                || Math.abs(longitude) > 180 || latitude == 0 && longitude == 0) {
            throw new IllegalArgumentException("Invalid place");
        }
    }

    private static RoadPoint toPoint(Map<String, Object> body) {
        if (body == null) {
            throw new IllegalArgumentException("Missing point");
        }
        Map<String, Object> clean = new LinkedHashMap<>(body);
        clean.remove("count");
        return RoadStoreFiles.MAPPER.convertValue(clean, RoadPoint.class);
    }

    private static String clip(String value, int length) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.length() > length ? trimmed.substring(0, length) : trimmed;
    }

    private static String checkedId(String id) {
        if (!RoadStore.validId(id)) {
            throw new NotFoundException();
        }
        return id;
    }

    private static byte[] readLimited(InputStream input, int limit) throws IOException {
        if (input == null) {
            throw new IllegalArgumentException("Empty body");
        }
        byte[] data = input.readNBytes(limit + 1);
        if (data.length > limit) {
            throw new WebApplicationException("Too large", Response.Status.REQUEST_ENTITY_TOO_LARGE);
        }
        return data;
    }

    // ---- points ----

    @GET
    @Path("points")
    public List<RoadPoint> points(
            @QueryParam("bbox") String bbox, @QueryParam("type") String type, @QueryParam("all") boolean all)
            throws Exception {
        boolean includeInactive = all && !permissionsService.notAdmin(getUserId());
        double[] box = parseBox(bbox);
        List<RoadPoint> result = new ArrayList<>();
        for (RoadPoint point : store.allPoints(includeInactive)) {
            if ((type == null || type.isBlank() || type.equals(point.getType())) && inBox(point, box)) {
                result.add(point);
            }
        }
        return result;
    }

    @POST
    @Path("points")
    public RoadPoint addPoint(Map<String, Object> body) throws Exception {
        permissionsService.checkAdmin(getUserId());
        RoadPoint point = toPoint(body);
        checkPlace(point.getLatitude(), point.getLongitude());
        if (point.getType() == null || point.getType().isBlank()) {
            point.setType(RoadPoint.CAMERA);
        }
        return store.addPoint(point, getUserId());
    }

    @PUT
    @Path("points/{id}")
    public RoadPoint updatePoint(@PathParam("id") String id, Map<String, Object> body) throws Exception {
        permissionsService.checkAdmin(getUserId());
        RoadPoint point = toPoint(body);
        checkPlace(point.getLatitude(), point.getLongitude());
        if (point.getType() == null || point.getType().isBlank()) {
            throw new IllegalArgumentException("Missing type");
        }
        RoadPoint saved = store.updatePoint(checkedId(id), point);
        if (saved == null) {
            throw new NotFoundException();
        }
        return saved;
    }

    @DELETE
    @Path("points/{id}")
    public Response removePoint(@PathParam("id") String id) throws Exception {
        permissionsService.checkAdmin(getUserId());
        if (!store.removePoint(checkedId(id))) {
            throw new NotFoundException();
        }
        return Response.noContent().build();
    }

    @POST
    @Path("points/{id}/photo")
    @Consumes("image/jpeg")
    public Response uploadPhoto(@PathParam("id") String id, InputStream input) throws Exception {
        permissionsService.checkAdmin(getUserId());
        byte[] data = readLimited(input, MAX_PHOTO);
        if (data.length < 3 || (data[0] & 0xFF) != 0xFF || (data[1] & 0xFF) != 0xD8) {
            throw new IllegalArgumentException("Not a JPEG photo");
        }
        if (!store.savePhoto(checkedId(id), data)) {
            throw new NotFoundException();
        }
        return Response.noContent().build();
    }

    @GET
    @Path("photo/{id}")
    @Produces("image/jpeg")
    public Response photo(@PathParam("id") String id) {
        var file = store.photoFile(id);
        if (file == null || !Files.exists(file)) {
            throw new NotFoundException();
        }
        return Response.ok(file.toFile(), "image/jpeg").header("Cache-Control", "max-age=86400").build();
    }

    // ---- reports ----

    public record ReportBody(String type, double latitude, double longitude, Double heading, String note) {
    }

    @POST
    @Path("reports")
    public RoadPoint report(ReportBody body) throws Exception {
        if (body == null || body.type() == null || !REPORT_TYPES.contains(body.type())) {
            throw new IllegalArgumentException("Type must be police, camera, danger or jam");
        }
        checkPlace(body.latitude(), body.longitude());
        double heading = body.heading() != null && body.heading() >= 0 && body.heading() < 360 ? body.heading() : -1;
        try {
            return store.report(body.type(), body.latitude(), body.longitude(), heading, clip(body.note(), 200),
                    getUserId());
        } catch (IllegalStateException e) {
            throw new WebApplicationException(e.getMessage(), 429);
        }
    }

    @GET
    @Path("reports")
    public List<Map<String, Object>> reports() throws Exception {
        permissionsService.checkAdmin(getUserId());
        List<Map<String, Object>> result = new ArrayList<>();
        for (RoadPoint report : store.pendingReports()) {
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("id", report.getId());
            item.put("type", report.getType());
            item.put("latitude", report.getLatitude());
            item.put("longitude", report.getLongitude());
            item.put("heading", report.getHeading());
            item.put("added", report.getAdded());
            item.put("addedBy", report.getAddedBy());
            item.put("note", report.getNote());
            item.put("count", store.reportCount(report));
            result.add(item);
        }
        return result;
    }

    @POST
    @Path("reports/{id}/approve")
    public Response approve(@PathParam("id") String id) throws Exception {
        permissionsService.checkAdmin(getUserId());
        if (store.approveReport(checkedId(id), getUserId()) == null) {
            throw new NotFoundException();
        }
        return Response.noContent().build();
    }

    @POST
    @Path("reports/{id}/reject")
    public Response reject(@PathParam("id") String id) throws Exception {
        permissionsService.checkAdmin(getUserId());
        if (!store.rejectReport(checkedId(id))) {
            throw new NotFoundException();
        }
        return Response.noContent().build();
    }

    // ---- speed table ----

    @GET
    @Path("limits")
    public List<RoadLimitRule> limits() {
        return store.limits();
    }

    @PUT
    @Path("limits")
    public List<RoadLimitRule> saveLimits(List<Map<String, Object>> body) throws Exception {
        permissionsService.checkAdmin(getUserId());
        if (body == null) {
            throw new IllegalArgumentException("Missing table");
        }
        List<RoadLimitRule> rules = RoadStoreFiles.MAPPER.convertValue(body, LIMITS);
        for (RoadLimitRule rule : rules) {
            if (rule.getCar() < 0 || rule.getCar() > 200 || rule.getHeavy() < 0 || rule.getHeavy() > 200) {
                throw new IllegalArgumentException("Limit out of range: " + rule.getRoad());
            }
        }
        store.saveLimits(rules, getUserId());
        return store.limits();
    }

    // ---- settings ----

    @GET
    @Path("settings")
    public Map<String, Object> settings() throws Exception {
        permissionsService.checkAdmin(getUserId());
        RoadSettings settings = store.settings();
        Map<String, Object> result = RoadStoreFiles.MAPPER.convertValue(
                settings, new TypeReference<LinkedHashMap<String, Object>>() {
                });
        result.put("trafficKey", "");
        result.put("hasTrafficKey", settings.getTrafficKey() != null && !settings.getTrafficKey().isBlank());
        return result;
    }

    @PUT
    @Path("settings")
    public Response saveSettings(Map<String, Object> body) throws Exception {
        permissionsService.checkAdmin(getUserId());
        if (body == null) {
            throw new IllegalArgumentException("Missing settings");
        }
        Map<String, Object> clean = new LinkedHashMap<>(body);
        clean.remove("hasTrafficKey");
        store.saveSettings(RoadStoreFiles.MAPPER.convertValue(clean, RoadSettings.class));
        return Response.noContent().build();
    }

    // ---- broadcasts ----

    @POST
    @Path("broadcasts")
    public RoadPoint addBroadcast(Map<String, Object> body) throws Exception {
        permissionsService.checkAdmin(getUserId());
        RoadPoint point = toPoint(body);
        if (point.getType() == null || !BROADCAST_TYPES.contains(point.getType())) {
            throw new IllegalArgumentException("Type must be closure, fog or danger");
        }
        checkPlace(point.getLatitude(), point.getLongitude());
        point.setMessage(clip(point.getMessage(), 300));
        point.setRadius(Math.max(0, Math.min(100_000, point.getRadius())));
        return store.addBroadcast(point, getUserId());
    }

    @GET
    @Path("broadcasts")
    public List<RoadPoint> broadcasts() throws Exception {
        permissionsService.checkAdmin(getUserId());
        return store.broadcasts();
    }

    @DELETE
    @Path("broadcasts/{id}")
    public Response removeBroadcast(@PathParam("id") String id) throws Exception {
        permissionsService.checkAdmin(getUserId());
        if (!store.removeBroadcast(checkedId(id))) {
            throw new NotFoundException();
        }
        return Response.noContent().build();
    }

    // ---- data versions ----

    @POST
    @Path("import")
    @Consumes({"text/csv", MediaType.TEXT_PLAIN, MediaType.APPLICATION_OCTET_STREAM})
    public RoadStore.ImportResult importCameras(@QueryParam("city") String city, InputStream input)
            throws Exception {
        permissionsService.checkAdmin(getUserId());
        if (city == null || city.isBlank() || !city.matches("[A-Za-z][A-Za-z \\-]{1,40}")) {
            throw new IllegalArgumentException("Missing city");
        }
        String csv = new String(readLimited(input, MAX_CSV), StandardCharsets.UTF_8);
        return store.importCameras(csv, city, getUserId());
    }

    @GET
    @Path("versions")
    public List<RoadStore.Version> versions() throws Exception {
        permissionsService.checkAdmin(getUserId());
        return store.versions();
    }

    @POST
    @Path("versions/{n}/activate")
    public Response activate(@PathParam("n") int version) throws Exception {
        permissionsService.checkAdmin(getUserId());
        if (!store.activate(version)) {
            throw new NotFoundException();
        }
        return Response.noContent().build();
    }

    // ---- driver mode, test, stats ----

    public record PhonePosition(
            long deviceId, double latitude, double longitude, double speed, Double course, Double accuracy,
            Long time) {
    }

    @POST
    @Path("position")
    public Response position(PhonePosition body) throws Exception {
        if (body == null) {
            throw new IllegalArgumentException("Missing position");
        }
        permissionsService.checkPermission(Device.class, getUserId(), body.deviceId());
        checkPlace(body.latitude(), body.longitude());
        if (body.accuracy() != null && body.accuracy() > 100) {
            return Response.noContent().build(); // too rough to time an alert
        }
        double course = body.course() != null && body.course() >= 0 && body.course() < 360 ? body.course() : -1;
        long now = System.currentTimeMillis();
        long time = body.time() != null && body.time() > 0 && body.time() <= now + 60_000L ? body.time() : now;
        engine.onPhonePosition(body.deviceId(), body.latitude(), body.longitude(), Math.max(0, body.speed()), course,
                time);
        return Response.noContent().build();
    }

    public record TestBody(long deviceId, String type) {
    }

    /** a short sample sentence of each feature (ur, hi, en), for the test button */
    static Map<String, String> sample(RoadFeature feature) {
        String[] text = switch (feature) {
            case CAMERA -> new String[] {
                "آگے سیف سٹی کیمرہ ہے، 40 سیکنڈ میں۔",
                "आगे सेफ़ सिटी कैमरा है, 40 सेकंड में।",
                "Safe City camera ahead, in 40 seconds."};
            case CAMERA_SPEED -> new String[] {
                "آگے 40 سیکنڈ میں کیمرہ ہے۔ آپ کی رفتار 78 ہے، یہاں حد 60 ہے۔ براہِ مہربانی رفتار کم کر لیں۔",
                "आगे 40 सेकंड में कैमरा है। आप की रफ़्तार 78 है, यहाँ हद 60 है। बराए मेहरबानी रफ़्तार कम कर लें।",
                "Camera ahead in 40 seconds. Your speed is 78, the limit here is 60. Please slow down."};
            case ROAD_LIMIT -> new String[] {
                "اس سڑک پر حد 70 ہے، آپ 84 پر ہیں۔",
                "इस सड़क पर हद 70 है, आप 84 पर हैं।",
                "The limit on this road is 70, you are at 84."};
            case MOTORWAY -> new String[] {
                "موٹروے پر حد 120 ہے، آپ 134 پر ہیں۔ براہِ مہربانی رفتار کم کر لیں۔",
                "मोटरवे पर हद 120 है, आप 134 पर हैं। बराए मेहरबानी रफ़्तार कम कर लें।",
                "The motorway limit is 120, you are at 134. Please slow down."};
            case POLICE -> new String[] {
                "آگے تقریباً 3 کلومیٹر پر موٹروے پولیس کی اسپیڈ چیک بتائی گئی ہے۔ حد 120 ہے۔",
                "आगे तक़रीबन 3 किलोमीटर पर मोटरवे पुलिस की स्पीड चेक बताई गई है। हद 120 है।",
                "A motorway police speed check was reported about 3 kilometres ahead. The limit is 120."};
            case RUSH -> new String[] {
                "آگے 3 کلومیٹر پر فیروزپور روڈ پر رش ہے، تقریباً 12 منٹ زیادہ لگیں گے۔",
                "आगे 3 किलोमीटर पर फ़िरोज़पुर रोड पर रश है, तक़रीबन 12 मिनट ज़्यादा लगेंगे।",
                "Heavy traffic on Ferozepur Road 3 kilometres ahead, about 12 minutes extra."};
            case ROUTE -> new String[] {
                "اگلے چوک سے بائیں لے کر جیل روڈ جائیں، تقریباً 8 منٹ بچیں گے۔",
                "अगले चौक से बाएँ ले कर जेल रोड जाएँ, तक़रीबन 8 मिनट बचेंगे।",
                "Turn left at the next junction to Jail Road, it saves about 8 minutes."};
            case USUAL_TRIP -> new String[] {
                "آج آفس کے راستے پر 15 منٹ زیادہ لگیں گے۔",
                "आज ऑफ़िस के रास्ते पर 15 मिनट ज़्यादा लगेंगे।",
                "The way to the office takes 15 minutes more today."};
            case SEAT_BELT -> new String[] {
                "سفر شروع۔ سِیٹ بیلٹ لگا لیں۔",
                "सफ़र शुरू। सीट बेल्ट लगा लें।",
                "Trip started. Please fasten your seat belt."};
            case NEW_CITY -> new String[] {
                "اسلام آباد میں خوش آمدید۔ یہاں سیف سٹی کیمرے ہیں، رفتار کا خیال رکھیں۔",
                "इस्लामाबाद में ख़ुश आमदीद। यहाँ सेफ़ सिटी कैमरे हैं, रफ़्तार का ख़याल रखें।",
                "Welcome to Islamabad. There are Safe City cameras here, please mind your speed."};
            case SCHOOL -> new String[] {
                "آگے اسکول ہے، آہستہ چلائیں۔",
                "आगे स्कूल है, आहिस्ता चलाएँ।",
                "School ahead, please drive slowly."};
            case BREAKER -> new String[] {
                "آگے اسپیڈ بریکر ہے۔",
                "आगे स्पीड ब्रेकर है।",
                "Speed breaker ahead."};
            case TOLL -> new String[] {
                "2 کلومیٹر بعد ٹول پلازہ ہے، رفتار 30 تک کم کریں۔",
                "2 किलोमीटर बाद टोल प्लाज़ा है, रफ़्तार 30 तक कम करें।",
                "Toll plaza in 2 kilometres, slow down to 30."};
            case RAILWAY -> new String[] {
                "آگے ریلوے پھاٹک ہے۔",
                "आगे रेलवे फाटक है।",
                "Railway crossing ahead."};
            case DANGER -> new String[] {
                "آگے خطرناک موڑ ہے، آہستہ چلائیں۔",
                "आगे ख़तरनाक मोड़ है, आहिस्ता चलाएँ।",
                "Dangerous turn ahead, please slow down."};
            case FOG -> new String[] {
                "موٹروے پر دھند ہے، فوگ لائٹس آن کریں اور رفتار کم رکھیں۔",
                "मोटरवे पर धुंध है, फ़ॉग लाइट्स ऑन करें और रफ़्तार कम रखें।",
                "Fog on the motorway, turn on your fog lights and keep your speed low."};
            case CLOSURE -> new String[] {
                "فیض آباد پر راستہ بند ہے۔",
                "फ़ैज़ाबाद पर रास्ता बंद है।",
                "The road is closed at Faizabad."};
            case LONG_DRIVE -> new String[] {
                "2 گھنٹے ہو گئے ہیں، 10 منٹ آرام کر لیں۔",
                "2 घंटे हो गए हैं, 10 मिनट आराम कर लें।",
                "You have been driving for 2 hours, please take a 10 minute break."};
            case HARSH -> new String[] {
                "اچانک بریک لگی، آرام سے چلائیں۔",
                "अचानक ब्रेक लगी, आराम से चलाएँ।",
                "Sudden braking, please drive gently."};
            case NIGHT -> new String[] {
                "توجہ فرمائیں! گاڑی رات 2 بجے چل رہی ہے۔",
                "तवज्जो फ़रमाइए! गाड़ी रात 2 बजे चल रही है।",
                "Attention please. The vehicle is moving at night, at 2."};
            case MAINTENANCE -> new String[] {
                "یاد دہانی: آئل چینج 500 کلومیٹر بعد ہے۔",
                "याद दहानी: ऑयल चेंज 500 किलोमीटर बाद है।",
                "Reminder: oil change is due in 500 kilometres."};
            case DOCUMENTS -> new String[] {
                "یاد دہانی: ٹوکن ٹیکس کی مدت 10 دن میں ختم ہو رہی ہے۔",
                "याद दहानी: टोकन टैक्स की मुद्दत 10 दिन में ख़त्म हो रही है।",
                "Reminder: the token tax ends in 10 days."};
            case DAILY_SUMMARY -> new String[] {
                "آج گاڑی 54 کلومیٹر چلی، سب سے زیادہ رفتار 92 رہی۔",
                "आज गाड़ी 54 किलोमीटर चली, सब से ज़्यादा रफ़्तार 92 रही।",
                "Today the vehicle drove 54 kilometres, top speed 92."};
        };
        return Map.of("ur", text[0], "hi", text[1], "en", text[2]);
    }

    @POST
    @Path("test")
    public Map<String, Object> test(TestBody body) throws Exception {
        if (body == null) {
            throw new IllegalArgumentException("Missing body");
        }
        permissionsService.checkPermission(Device.class, getUserId(), body.deviceId());
        RoadFeature feature = RoadFeature.of(body.type() != null ? body.type() : "camera")
                .orElseThrow(() -> new IllegalArgumentException("Unknown feature"));
        String mapsUrl = feature == RoadFeature.ROUTE
                ? "https://www.google.com/maps/dir/?api=1&destination=31.5497,74.3436&travelmode=driving" : null;
        int sent = roadVoice.send(body.deviceId(), feature, sample(feature), mapsUrl, Set.of(getUserId()));
        return Map.of("sent", sent);
    }

    /** for every account: the road alert switches the administrator turned off for everyone (hidden in the app) */
    @GET
    @Path("features")
    public Map<String, Object> features() {
        return Map.of("off", new ArrayList<>(store.settings().getServerOff()));
    }

    @GET
    @Path("stats")
    public Map<String, Object> stats() throws Exception {
        permissionsService.checkAdmin(getUserId());
        Map<String, Object> result = new LinkedHashMap<>(store.stats());
        result.put("trafficCallsThisMonth", traffic.callsThisMonth());
        return result;
    }

}
