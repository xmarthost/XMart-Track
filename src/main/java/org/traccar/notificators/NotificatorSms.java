/*
 * Copyright 2017 - 2024 Anton Tananaev (anton@traccar.org)
 * Copyright 2017 - 2018 Andrey Kunitsyn (andrey@traccar.org)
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

import org.traccar.model.Event;
import org.traccar.model.Position;
import org.traccar.model.User;
import org.traccar.notification.NotificationFormatter;
import org.traccar.notification.NotificationMessage;

import jakarta.inject.Inject;
import jakarta.inject.Singleton;
import java.util.concurrent.CompletableFuture;

/**
 * XMart: alert SMS go through {@link XmartAlertSms} (WhatsApp &amp; SMS numbers of the vehicle and the
 * account, Pakistani mobile numbers only, on/off switches of the admin and the dealer, admin's texts).
 */
@Singleton
public class NotificatorSms extends Notificator {

    private final XmartAlertSms alertSms;

    @Inject
    public NotificatorSms(NotificationFormatter notificationFormatter, XmartAlertSms alertSms) {
        super(notificationFormatter);
        this.alertSms = alertSms;
    }

    @Override
    public CompletableFuture<Void> sendAsync(User user, NotificationMessage message, Event event, Position position) {
        return alertSms.send(user, message, event, position);
    }

}
