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
package org.traccar.sms;

import com.google.api.core.ApiFutureCallback;
import com.google.api.core.ApiFutures;
import com.google.auth.oauth2.GoogleCredentials;
import com.google.common.util.concurrent.MoreExecutors;
import com.google.firebase.FirebaseApp;
import com.google.firebase.FirebaseOptions;
import com.google.firebase.messaging.AndroidConfig;
import com.google.firebase.messaging.FirebaseMessaging;
import com.google.firebase.messaging.FirebaseMessagingException;
import com.google.firebase.messaging.Message;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.traccar.config.Config;
import org.traccar.config.Keys;
import org.traccar.model.Server;

import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.List;

/**
 * Instant delivery to the XMart SMS app with Firebase Cloud Messaging (the way the Traccar SMS gateway
 * works): every queued SMS is pushed to the phone as a high-priority data message, which Android
 * delivers through Google Play services even when the screen is off and the app sleeps. The app's own
 * connection (long poll) stays as the backup and takes any message the push did not deliver.
 */
public final class XmartSmsPush {

    private static final Logger LOGGER = LoggerFactory.getLogger(XmartSmsPush.class);

    public static final String KEY_TOKENS = "xm.sms.fcmTokens";
    static final long PUSH_LEASE_MS = 45_000; // the app confirms within this time, else the long poll takes it

    private static volatile FirebaseMessaging messaging;

    private XmartSmsPush() {
    }

    /** uses the Firebase service account of the server (the same one as the XMart Track app's alerts) */
    public static synchronized void init(Config config) {
        if (messaging != null || !config.hasKey(Keys.NOTIFICATOR_FIREBASE_SERVICE_ACCOUNT)) {
            return;
        }
        try {
            var credentials = GoogleCredentials.fromStream(new ByteArrayInputStream(
                    config.getString(Keys.NOTIFICATOR_FIREBASE_SERVICE_ACCOUNT).getBytes(StandardCharsets.UTF_8)));
            FirebaseApp app = FirebaseApp.initializeApp(
                    FirebaseOptions.builder().setCredentials(credentials).build(), "xmart-sms");
            messaging = FirebaseMessaging.getInstance(app);
        } catch (Exception e) {
            LOGGER.warn("XMart SMS push is off: Firebase could not start", e);
        }
    }

    public static boolean available() {
        return messaging != null;
    }

    public static List<String> tokens(Server server) {
        String value = server != null ? server.getString(KEY_TOKENS) : null;
        if (value == null || value.isBlank()) {
            return List.of();
        }
        return Arrays.stream(value.split(",")).map(String::trim).filter(token -> !token.isEmpty()).toList();
    }

    /** pushes the SMS to the phone(s); true when a push was handed to Firebase */
    public static boolean push(Server server, long id, String phone, String text) {
        List<String> tokens = tokens(server);
        if (messaging == null || tokens.isEmpty()) {
            return false;
        }
        for (String token : tokens) {
            Message message = Message.builder()
                    .setToken(token)
                    .putData("type", "sms")
                    .putData("id", String.valueOf(id))
                    .putData("phone", phone)
                    .putData("message", text)
                    .putData("created", String.valueOf(System.currentTimeMillis()))
                    .setAndroidConfig(AndroidConfig.builder()
                            .setPriority(AndroidConfig.Priority.HIGH)
                            .setTtl(XmartSmsQueue.MAX_AGE_MS) // Firebase drops it if the phone is off longer
                            .build())
                    .build();
            ApiFutures.addCallback(messaging.sendAsync(message), new ApiFutureCallback<>() {
                @Override
                public void onSuccess(String result) {
                    LOGGER.info("SMS #{} pushed to the XMart SMS app", id);
                }

                @Override
                public void onFailure(Throwable error) {
                    String code = error instanceof FirebaseMessagingException fme && fme.getMessagingErrorCode() != null
                            ? fme.getMessagingErrorCode().name() : error.getMessage();
                    LOGGER.warn("SMS #{} push failed ({}); the app's own connection takes it", id, code);
                    XmartSmsQueue.release(id);
                }
            }, MoreExecutors.directExecutor());
        }
        return true;
    }

}
