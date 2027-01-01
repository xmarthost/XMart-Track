/*
 * Copyright 2018 - 2026 Anton Tananaev (anton@traccar.org)
 * Copyright 2018 Andrey Kunitsyn (andrey@traccar.org)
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
package org.traccar.notificators;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.google.api.core.ApiFutureCallback;
import com.google.api.core.ApiFutures;
import com.google.auth.oauth2.GoogleCredentials;
import com.google.common.util.concurrent.MoreExecutors;
import com.google.firebase.FirebaseApp;
import com.google.firebase.FirebaseOptions;
import com.google.firebase.messaging.AndroidConfig;
import com.google.firebase.messaging.AndroidNotification;
import com.google.firebase.messaging.ApnsConfig;
import com.google.firebase.messaging.Aps;
import com.google.firebase.messaging.ApsAlert;
import com.google.firebase.messaging.BatchResponse;
import com.google.firebase.messaging.FirebaseMessaging;
import com.google.firebase.messaging.MessagingErrorCode;
import com.google.firebase.messaging.MulticastMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.traccar.config.Config;
import org.traccar.config.Keys;
import org.traccar.database.MediaManager;
import org.traccar.helper.model.UserUtil;
import org.traccar.model.Device;
import org.traccar.model.Event;
import org.traccar.model.Geofence;
import org.traccar.model.ObjectOperation;
import org.traccar.model.Position;
import org.traccar.model.Server;
import org.traccar.model.User;
import org.traccar.notification.NotificationFormatter;
import org.traccar.notification.NotificationMessage;
import org.traccar.session.cache.CacheManager;
import org.traccar.storage.Storage;
import org.traccar.storage.query.Columns;
import org.traccar.storage.query.Condition;
import org.traccar.storage.query.Request;

import jakarta.inject.Inject;
import jakarta.inject.Singleton;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;

@Singleton
public class NotificatorFirebase extends Notificator {

    private static final Logger LOGGER = LoggerFactory.getLogger(NotificatorFirebase.class);

    private final Storage storage;
    private final CacheManager cacheManager;
    private final ObjectMapper objectMapper;
    private final String mode;
    private final FirebaseMessaging firebaseMessaging;
    private final XmartCloudVoice cloudVoice;

    @Inject
    public NotificatorFirebase(
            Config config, NotificationFormatter notificationFormatter,
            Storage storage, CacheManager cacheManager, ObjectMapper objectMapper,
            XmartCloudVoice cloudVoice) throws IOException {
        super(notificationFormatter);
        this.cloudVoice = cloudVoice;
        this.storage = storage;
        this.cacheManager = cacheManager;
        this.objectMapper = objectMapper;
        this.mode = config.getString(Keys.NOTIFICATOR_FIREBASE_MODE);

        InputStream serviceAccount = new ByteArrayInputStream(
                config.getString(Keys.NOTIFICATOR_FIREBASE_SERVICE_ACCOUNT).getBytes(StandardCharsets.UTF_8));

        FirebaseOptions options = FirebaseOptions.builder()
                .setCredentials(GoogleCredentials.fromStream(serviceAccount))
                .build();

        firebaseMessaging = FirebaseMessaging.getInstance(
                FirebaseApp.initializeApp(options, "manager"));
    }

    private String imageUrl(Device device, Position position) {
        String webUrl = cacheManager.getConfig().getString(Keys.WEB_URL);
        if (device == null || position == null || webUrl == null) {
            return null;
        }
        String image = position.getString(Position.KEY_IMAGE);
        if (!MediaManager.isShared(image)) {
            return null;
        }
        return webUrl.replaceAll("/+$", "") + "/api/media/" + device.getUniqueId() + "/" + image;
    }

    /**
     * Voice alert for one account (called by NotificationManager for every voice event, whether or not the
     * account has a push alert of that type): the phone speaks it, even when the app is closed.
     */
    public void speak(User user, Event event, Position position) {
        if (!user.hasAttribute("notificationTokens")) {
            return;
        }
        List<String> tokens = Arrays.stream(user.getString("notificationTokens").split("[, ]"))
                .filter(token -> !token.isEmpty()).toList();
        if (tokens.isEmpty()) {
            return;
        }
        // the online voice may take a second to make the sound: not on the event thread
        CompletableFuture.runAsync(() -> {
            try {
                sendVoice(user, event, position, tokens);
            } catch (RuntimeException e) {
                LOGGER.warn("Voice alert failed", e);
            }
        });
    }

    // voice alert: a separate data-only message the app speaks (XmVoiceMessagingService), even when it is closed
    /** a vehicle voice alert is spoken only right away: older than this (late tracker data) it is skipped */
    static final long VOICE_MAX_AGE = 60_000;
    /** the same alert of the same vehicle is not spoken twice within this time */
    static final long VOICE_REPEAT_GAP = 60_000;

    private final Map<String, Long> lastVoice = new ConcurrentHashMap<>();

    /** whether the event is recent enough to be spoken (an event a little in the future, tracker clock, counts) */
    static boolean freshForVoice(Event event, long now) {
        return freshForVoice(event, null, now);
    }

    /**
     * Late = stored data the tracker sends afterwards (archive flag, or a valid GPS time more than a minute old).
     * Without a GPS fix (engine just started in a garage) the tracker repeats the time of its LAST fix, often
     * hours old although the alert is new: then the time the server received it counts.
     */
    static boolean freshForVoice(Event event, Position position, long now) {
        if (position != null) {
            if (position.getBoolean(Position.KEY_ARCHIVE)) {
                return false;
            }
            boolean gpsTime = position.getValid() && !position.getOutdated();
            if (!gpsTime && position.getServerTime() != null) {
                return now - position.getServerTime().getTime() <= VOICE_MAX_AGE;
            }
        }
        return event.getEventTime() == null || now - event.getEventTime().getTime() <= VOICE_MAX_AGE;
    }

    /** false when the same alert of this vehicle was spoken to this account a moment ago */
    boolean firstVoice(long userId, Event event, long now) {
        return firstVoice(lastVoice, userId, event, now);
    }

    static boolean firstVoice(Map<String, Long> lastVoice, long userId, Event event, long now) {
        String key = userId + "|" + event.getDeviceId() + "|" + event.getType() + "|"
                + (event.getString(Position.KEY_ALARM) != null ? event.getString(Position.KEY_ALARM) : "");
        Long last = lastVoice.get(key);
        if (last != null && now - last < VOICE_REPEAT_GAP) {
            return false;
        }
        lastVoice.put(key, now);
        if (lastVoice.size() > 20_000) {
            lastVoice.values().removeIf(time -> now - time > VOICE_REPEAT_GAP);
        }
        return true;
    }

    private void sendVoice(User user, Event event, Position position, List<String> tokens) {
        Server server = cacheManager.getServer();
        if (!XmartVoice.wanted(server, user, event)) {
            return;
        }
        long now = System.currentTimeMillis();
        if (!freshForVoice(event, position, now)) {
            LOGGER.info("Voice alert of device {} not spoken: the event is {} s old", event.getDeviceId(),
                    (now - event.getEventTime().getTime()) / 1000);
            return;
        }
        if (!firstVoice(user.getId(), event, now)) {
            return;
        }
        Device device = cacheManager.getObject(Device.class, event.getDeviceId());
        Geofence geofence = event.getGeofenceId() > 0
                ? cacheManager.getObject(Geofence.class, event.getGeofenceId()) : null;
        var texts = XmartVoice.texts(event, device != null ? device.getName() : null,
                position, geofence != null ? geofence.getName() : null);
        if (texts == null) {
            return;
        }
        // an old alert is not spoken: the phone also drops it when it arrives more than a minute late
        String key = event.getId() > 0 ? "e" + event.getId()
                : "d" + event.getDeviceId() + event.getType() + event.getEventTime().getTime();
        sendSpeech(user, event.getDeviceId(), texts, VOICE_MAX_AGE, Map.of("xmKey", key), tokens);
    }

    /**
     * XMart road alerts (org.traccar.road.RoadVoice): any spoken text for one account, sent like the voice alerts
     * (same language, phone voice and online voice), plus xmKind (road / owner), xmRoadType (feature key) and,
     * with a Google Maps link, xmMapsUrl and xmTitle for a visible notification. Off the calling thread.
     */
    public void speakRoad(User user, long deviceId, String kind, String roadType, Map<String, String> texts,
            String mapsUrl, long ttl) {
        if (!user.hasAttribute("notificationTokens") || texts == null) {
            return;
        }
        // only phones whose app knows road alerts (they register with road = true, v2.42.3+): an older app,
        // e.g. the Play Store version before the update, would speak them without its switches
        String road = user.getString("xm.road.tokens");
        List<String> roadTokens = road != null ? Arrays.asList(road.split("[, ]")) : List.of();
        List<String> tokens = Arrays.stream(user.getString("notificationTokens").split("[, ]"))
                .filter(token -> !token.isEmpty() && roadTokens.contains(token)).toList();
        if (tokens.isEmpty()) {
            return;
        }
        Map<String, String> extra = new LinkedHashMap<>();
        extra.put("xmKind", kind);
        extra.put("xmRoadType", roadType);
        if (mapsUrl != null && !mapsUrl.isEmpty()) {
            extra.put("xmMapsUrl", mapsUrl);
            String title = texts.get("title");
            extra.put("xmTitle", title != null && !title.isEmpty() ? title : "XMart Track");
        }
        CompletableFuture.runAsync(() -> {
            try {
                sendSpeech(user, deviceId, texts, ttl, extra, tokens);
            } catch (RuntimeException e) {
                LOGGER.warn("Road voice alert failed", e);
            }
        });
    }

    // the data-only message the app speaks (XmVoiceMessagingService), even when it is closed; iPhones get a
    // visible notification whose sound is the AI voice instead (XmartIosPush)
    private void sendSpeech(User user, long deviceId, Map<String, String> texts, long ttl,
            Map<String, String> extra, List<String> tokens) {
        Server server = cacheManager.getServer();
        // Voice alerts -> Alert length: short ("Ignition on") or the full sentence (default)
        boolean brief = XmartVoice.shortStyle(server, user);
        boolean english = "en".equals(XmartVoice.setting(server, user, XmartVoice.KEY_LANGUAGE));
        List<String> iphones = XmartIosPush.voiceTokens(user, tokens, deviceId);
        List<String> phones = tokens.stream().filter(token -> !XmartIosPush.isIos(user, token)).toList();
        // natural online Urdu voice (administrator's choice): the phone plays this MP3 instead of its own voice
        String audio = cloudVoice.enabled() && !english
                ? cloudVoice.synthesize(XmartVoice.pick(texts, "ur", brief)) : null;
        String webUrl = cacheManager.getConfig().getString(Keys.WEB_URL);
        String audioUrl = audio != null && webUrl != null
                ? webUrl.replaceAll("/+$", "") + "/api/xmart/voice/audio/" + audio : null;

        if (!phones.isEmpty()) {
            var voice = MulticastMessage.builder()
                    .setAndroidConfig(AndroidConfig.builder()
                            .setPriority(AndroidConfig.Priority.HIGH)
                            .setTtl(ttl)
                            .build())
                    // the phone speaks only for the vehicles chosen on that phone (Voice alerts -> My vehicles)
                    .putData("xmDeviceId", String.valueOf(deviceId))
                    .putData("xmUserId", String.valueOf(user.getId()))
                    .putData("xmSpeakUr", XmartVoice.pick(texts, "ur", brief))
                    .putData("xmSpeakHi", XmartVoice.pick(texts, "hi", brief))
                    .putData("xmSpeakEn", XmartVoice.pick(texts, "en", brief))
                    .putData("xmSpeakLang", english ? "en" : "ur")
                    // when the server sent it: the phone does not speak it more than a minute later
                    .putData("xmSentAt", String.valueOf(System.currentTimeMillis()));
            String voiceName = XmartVoice.setting(server, user, XmartVoice.KEY_VOICE);
            if (voiceName != null && !voiceName.isEmpty()) {
                voice.putData("xmSpeakVoice", voiceName);
            }
            if (audioUrl != null) {
                voice.putData("xmSpeakUrl", audioUrl);
            }
            extra.forEach(voice::putData);
            addTokens(voice, phones);
            firebaseMessaging.sendEachForMulticastAsync(voice.build());
        }

        if (!iphones.isEmpty()) {
            // the WAV is made before the push goes, so the phone only downloads it (it has a few seconds)
            boolean sound = audio != null && cloudVoice.wav(audio) != null;
            Device device = deviceId > 0 ? cacheManager.getObject(Device.class, deviceId) : null;
            String title = extra.containsKey("xmTitle") ? extra.get("xmTitle")
                    : texts.get("title") != null && !texts.get("title").isEmpty() ? texts.get("title")
                    : device != null ? "\uD83D\uDE98 " + device.getName() : "XMart Track";
            var aps = Aps.builder()
                    .setAlert(ApsAlert.builder()
                            .setTitle(title)
                            // the short text to read: the full one spells the number out for the voice
                            // ("ایل اِی اے..."), and the title already names the vehicle
                            .setBody(XmartVoice.pick(texts, english ? "en" : "ur", true))
                            .build())
                    .setSound("default")
                    .setMutableContent(sound);
            var ios = MulticastMessage.builder()
                    .setApnsConfig(ApnsConfig.builder()
                            .setAps(aps.build())
                            .putHeader("apns-priority", "10")
                            .putHeader("apns-expiration", String.valueOf((System.currentTimeMillis() + ttl) / 1000))
                            .build())
                    .putData("xmDeviceId", String.valueOf(deviceId))
                    .putData("xmUserId", String.valueOf(user.getId()))
                    .putData("xmVoice", "1");
            if (sound) {
                ios.putData("xmSoundUrl", audioUrl + ".wav");
            }
            extra.forEach(ios::putData);
            addTokens(ios, iphones);
            firebaseMessaging.sendEachForMulticastAsync(ios.build());
        }
    }

    private static void addTokens(MulticastMessage.Builder message, List<String> tokens) {
        for (String token : tokens) {
            if (token.length() == 22) {
                message.addFid(token);
            } else {
                message.addToken(token);
            }
        }
    }

    @Override
    public CompletableFuture<Void> sendAsync(User user, NotificationMessage message, Event event, Position position) {
        if (!user.hasAttribute("notificationTokens")) {
            return CompletableFuture.completedFuture(null);
        }

        List<String> registrationTokens = new ArrayList<>(
                Arrays.asList(user.getString("notificationTokens").split("[, ]")));
        registrationTokens.removeIf(String::isEmpty);
        registrationTokens.sort(Comparator.comparing(token -> token.length() == 22));
        // each phone gets only the vehicles chosen on it (Notification Settings -> Vehicles on this phone)
        if (event != null) {
            registrationTokens.removeIf(token -> !XmartIosPush.getsAlerts(user, token, event.getDeviceId()));
            if (registrationTokens.isEmpty()) {
                return CompletableFuture.completedFuture(null);
            }
        }
        // an iPhone that hears this event as a voice notification does not get it twice
        if (event != null && XmartVoice.wanted(cacheManager.getServer(), user, event)) {
            registrationTokens.removeAll(XmartIosPush.voiceTokens(user, registrationTokens, event.getDeviceId()));
            if (registrationTokens.isEmpty()) {
                return CompletableFuture.completedFuture(null);
            }
        }

        // vehicle alerts must ring right away: high priority (delivered in doze) on the app's
        // "xm_alerts" channel, which the XMart Track app creates with sound and vibration
        var androidConfig = AndroidConfig.builder()
                .setPriority(AndroidConfig.Priority.HIGH)
                .setNotification(AndroidNotification.builder()
                        .setSound("default")
                        .setChannelId("xm_alerts")
                        .setDefaultVibrateTimings(true)
                        .build());

        var apnsConfig = ApnsConfig.builder()
                .setAps(Aps.builder().setSound("default").build());

        if (message.priority()) {
            apnsConfig.putHeader("apns-priority", "10");
        }

        var messageBuilder = MulticastMessage.builder()
                .setAndroidConfig(androidConfig.build())
                .setApnsConfig(apnsConfig.build());
        for (String token : registrationTokens) {
            if (token.length() == 22) {
                messageBuilder.addFid(token);
            } else {
                messageBuilder.addToken(token);
            }
        }

        if (!"data".equals(mode)) {
            String title = message.subject();
            String body = message.digest();
            Device device = event != null ? cacheManager.getObject(Device.class, event.getDeviceId()) : null;
            if (device != null) {
                // short, readable phone notification: vehicle, what happened, time, place
                SimpleDateFormat time = new SimpleDateFormat("HH:mm", Locale.US);
                time.setTimeZone(UserUtil.getTimezone(cacheManager.getServer(), user));
                title = "🚘 " + device.getName();
                body = NotificatorXmartWhatsapp.titleFor(event) + " • " + time.format(event.getEventTime());
                if (position != null && position.getAddress() != null && !position.getAddress().isBlank()) {
                    body += "\n📍 " + position.getAddress();
                }
            }
            var notification = com.google.firebase.messaging.Notification.builder()
                    .setTitle(title)
                    .setBody(body);
            String image = imageUrl(device, position);
            if (image != null) {
                notification.setImage(image); // AI camera alarm: the photo shows inside the notification
                messageBuilder.putData("image", image);
            }
            messageBuilder.setNotification(notification.build());
        }

        if (event != null) {
            messageBuilder.putData("eventId", String.valueOf(event.getId()));
            if (!"direct".equals(mode)) {
                try {
                    messageBuilder.putData("event", objectMapper.writeValueAsString(event));
                    if (position != null) {
                        messageBuilder.putData("position", objectMapper.writeValueAsString(position));
                    }
                } catch (JsonProcessingException e) {
                    LOGGER.warn("Firebase data serialization error", e);
                }
            }
        }

        var future = new CompletableFuture<Void>();
        var apiFuture = firebaseMessaging.sendEachForMulticastAsync(messageBuilder.build());
        ApiFutures.addCallback(apiFuture, new ApiFutureCallback<>() {
            @Override
            public void onSuccess(BatchResponse result) {
                try {
                    List<String> failedTokens = new LinkedList<>();
                    var iterator = result.getResponses().listIterator();
                    while (iterator.hasNext()) {
                        int index = iterator.nextIndex();
                        var response = iterator.next();
                        if (!response.isSuccessful()) {
                            MessagingErrorCode error = response.getException().getMessagingErrorCode();
                            if (error == MessagingErrorCode.INVALID_ARGUMENT
                                    || error == MessagingErrorCode.UNREGISTERED) {
                                failedTokens.add(registrationTokens.get(index));
                            }
                            LOGGER.warn("Firebase user {} error", user.getId(), response.getException());
                        }
                    }
                    if (!failedTokens.isEmpty()) {
                        // all the account's tokens (iPhones left out of this message too), less the dead ones
                        List<String> kept = new ArrayList<>(XmartIosPush.list(user.getString("notificationTokens")));
                        kept.removeAll(failedTokens);
                        if (kept.isEmpty()) {
                            user.removeAttribute("notificationTokens");
                        } else {
                            user.set("notificationTokens", String.join(",", kept));
                        }
                        try {
                            storage.updateObject(user, new Request(
                                    new Columns.Include("attributes"),
                                    new Condition.Equals("id", user.getId())));
                            cacheManager.invalidateObject(true, User.class, user.getId(), ObjectOperation.UPDATE);
                        } catch (Exception e) {
                            LOGGER.warn("Firebase token cleanup error", e);
                        }
                    }
                    future.complete(null);
                } catch (Exception e) {
                    future.completeExceptionally(e);
                }
            }

            @Override
            public void onFailure(Throwable throwable) {
                future.completeExceptionally(throwable);
            }
        }, MoreExecutors.directExecutor());
        return future;
    }

}
