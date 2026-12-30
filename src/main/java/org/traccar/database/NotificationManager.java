/*
 * Copyright 2016 - 2026 Anton Tananaev (anton@traccar.org)
 * Copyright 2016 - 2018 Andrey Kunitsyn (andrey@traccar.org)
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
package org.traccar.database;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.traccar.config.Config;
import org.traccar.config.Keys;
import org.traccar.forward.EventData;
import org.traccar.forward.EventForwarder;
import org.traccar.geocoder.Geocoder;
import org.traccar.helper.DateUtil;
import org.traccar.model.Calendar;
import org.traccar.model.Device;
import org.traccar.model.Event;
import org.traccar.model.Geofence;
import org.traccar.model.Maintenance;
import org.traccar.model.Notification;
import org.traccar.model.Position;
import org.traccar.model.User;
import org.traccar.notification.NotificatorManager;
import org.traccar.notification.SpeedAlertLimit;
import org.traccar.notificators.NotificatorFirebase;
import org.traccar.notificators.XmartVoice;
import org.traccar.session.cache.CacheManager;
import org.traccar.storage.Storage;
import org.traccar.storage.StorageException;
import org.traccar.storage.query.Columns;
import org.traccar.storage.query.Condition;
import org.traccar.storage.query.Request;

import jakarta.annotation.Nullable;
import jakarta.inject.Inject;
import jakarta.inject.Singleton;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Map.Entry;
import java.util.Set;

@Singleton
public class NotificationManager {

    private static final Logger LOGGER = LoggerFactory.getLogger(NotificationManager.class);

    private final Storage storage;
    private final CacheManager cacheManager;
    private final EventForwarder eventForwarder;
    private final NotificatorManager notificatorManager;
    private final Geocoder geocoder;

    private final boolean geocodeOnRequest;
    private final long timeThreshold;
    private final Set<Long> blockedUsers = new HashSet<>();

    @Inject
    public NotificationManager(
            Config config, Storage storage, CacheManager cacheManager, @Nullable EventForwarder eventForwarder,
            NotificatorManager notificatorManager, @Nullable Geocoder geocoder) {
        this.storage = storage;
        this.cacheManager = cacheManager;
        this.eventForwarder = eventForwarder;
        this.notificatorManager = notificatorManager;
        this.geocoder = geocoder;
        geocodeOnRequest = config.getBoolean(Keys.GEOCODER_ON_REQUEST);
        timeThreshold = config.getLong(Keys.NOTIFICATOR_TIME_THRESHOLD);
        String blockedUsersString = config.getString(Keys.NOTIFICATION_BLOCK_USERS);
        if (blockedUsersString != null) {
            for (String userIdString : blockedUsersString.split(",")) {
                blockedUsers.add(Long.parseLong(userIdString));
            }
        }
    }

    private boolean matches(Notification notification, Event event) {
        if (!notification.getType().equals(event.getType())) {
            return false;
        }
        if (event.getType().equals(Event.TYPE_ALARM)) {
            String alarmsAttribute = notification.getString("alarms");
            if (alarmsAttribute == null || !Arrays.asList(alarmsAttribute.split(","))
                    .contains(event.getString(Position.KEY_ALARM))) {
                return false;
            }
        }
        String geofenceIdsString = notification.getString("geofenceIds");
        if (geofenceIdsString != null && Arrays.stream(geofenceIdsString.split(",")).map(Long::parseLong)
                .noneMatch(geofenceId -> geofenceId == event.getGeofenceId())) {
            return false;
        }
        long calendarId = notification.getCalendarId();
        Calendar calendar = calendarId != 0 ? cacheManager.getObject(Calendar.class, calendarId) : null;
        return calendar == null || calendar.checkMoment(event.getEventTime());
    }

    private static final long DEFAULT_ALERTS_REFRESH = 60_000;
    private List<Notification> defaultAlerts = List.of();
    private long defaultAlertsTime;

    /**
     * XMart: the alerts the administrator chose on the "WhatsApp &amp; SMS Alerts" page. They are the
     * default for every vehicle whose accounts have no alert of that type of their own (customers and
     * dealers no longer have that page).
     */
    private synchronized List<Notification> defaultAlerts() {
        long now = System.currentTimeMillis();
        if (now - defaultAlertsTime > DEFAULT_ALERTS_REFRESH) {
            defaultAlertsTime = now;
            try {
                List<Notification> result = new ArrayList<>();
                for (User admin : storage.getObjects(User.class, new Request(
                        new Columns.All(), new Condition.Equals("administrator", true)))) {
                    storage.getObjects(Notification.class, new Request(
                            new Columns.All(), new Condition.Permission(User.class, admin.getId(), Notification.class)))
                            .stream()
                            .filter(notification -> notification.getBoolean("xmSms") && notification.getAlways())
                            .forEach(result::add);
                }
                defaultAlerts = List.copyOf(result);
            } catch (StorageException e) {
                LOGGER.warn("Default alerts could not be loaded", e);
            }
        }
        return defaultAlerts;
    }

    private void updateEvent(Event event, Position position) {
        try {
            event.setId(storage.addObject(event, new Request(new Columns.Exclude("id"))));
        } catch (StorageException error) {
            LOGGER.warn("Event save error", error);
        }

        forwardEvent(event, position);

        if (System.currentTimeMillis() - event.getEventTime().getTime() > timeThreshold) {
            LOGGER.info("Skipping notifications for old event");
            return;
        }

        // XMart: at most two speed alerts in 10 minutes, then a 15-minute pause (still kept in the history)
        if (Event.TYPE_DEVICE_OVERSPEED.equals(event.getType())
                && !SpeedAlertLimit.allow(event.getDeviceId(), System.currentTimeMillis())) {
            LOGGER.info("Overspeed alert of device {} not sent: two in the last 10 minutes", event.getDeviceId());
            return;
        }

        var notifications = cacheManager.getDeviceNotifications(event.getDeviceId()).stream()
                .filter(notification -> matches(notification, event))
                .toList();

        Device device = cacheManager.getObject(Device.class, event.getDeviceId());
        LOGGER.info(
                "Event id: {}, time: {}, type: {}, notifications: {}",
                device.getUniqueId(),
                DateUtil.formatDate(event.getEventTime(), false),
                event.getType(),
                notifications.size());

        // XMart: a vehicle's alerts go to the account it belongs to: its customer; with no customer, the
        // dealer; with neither, the administrator. Those who only manage the vehicle get none of its alerts.
        Set<User> linked = cacheManager.getDeviceObjects(event.getDeviceId(), User.class);
        Set<User> owners = new HashSet<>();
        for (User user : linked) {
            if (!user.getAdministrator() && user.getUserLimit() == 0) {
                owners.add(user);
            }
        }
        if (owners.isEmpty()) {
            for (User user : linked) {
                if (!user.getAdministrator()) {
                    owners.add(user);
                }
            }
        }
        Map<Notification, Set<User>> deliveries = new LinkedHashMap<>();
        for (Notification notification : notifications) {
            Set<User> users = new HashSet<>(
                    cacheManager.getNotificationUsers(notification.getId(), event.getDeviceId()));
            if (!owners.isEmpty()) {
                users.removeIf(user -> owners.stream().noneMatch(owner -> owner.getId() == user.getId()));
            }
            if (!users.isEmpty()) {
                deliveries.put(notification, users);
            }
        }

        // no alert of this type on the vehicle's own accounts: the administrator's choice applies to them
        if (deliveries.isEmpty()) {
            Set<User> recipients = owners;
            if (!recipients.isEmpty()) {
                defaultAlerts().stream()
                        .filter(notification -> matches(notification, event))
                        .forEach(notification -> deliveries.put(notification, recipients));
            }
        }

        speak(owners.isEmpty() ? linked : owners, event, position);

        if (!deliveries.isEmpty()) {
            if (position != null && position.getAddress() == null && geocodeOnRequest && geocoder != null) {
                try {
                    position.setAddress(geocoder.getAddress(position.getLatitude(), position.getLongitude(), null));
                } catch (RuntimeException error) {
                    LOGGER.warn("Address lookup for notification failed", error);
                }
            }

            deliveries.forEach((notification, users) -> {
                users.forEach(user -> {
                    if (blockedUsers.contains(user.getId()) || user.getDisabled()) {
                        LOGGER.info("User {} notification blocked", user.getId());
                        return;
                    }
                    for (String notificator : notification.getNotificatorsTypes()) {
                        // one broken notificator (e.g. push setup) must not stop the others or the tracker
                        try {
                            notificatorManager.getNotificator(notificator)
                                    .sendAsync(notification, user, event, position)
                                    .exceptionally(throwable -> {
                                        LOGGER.warn("Notification failed ({})", notificator, throwable);
                                        return null;
                                    });
                        } catch (Throwable error) {
                            LOGGER.warn("Notification failed ({})", notificator, error);
                        }
                    }
                });
            });
        }
    }

    /**
     * XMart voice alerts: spoken on the phones of the vehicle's accounts for every voice event (all types on by
     * default, each account can switch types off in the app), independent of the push alert setup.
     */
    private void speak(Set<User> users, Event event, Position position) {
        if (!XmartVoice.isVoiceEvent(event) || users.isEmpty()) {
            return;
        }
        NotificatorFirebase firebase;
        try {
            if (!(notificatorManager.getNotificator("firebase") instanceof NotificatorFirebase found)) {
                return;
            }
            firebase = found;
        } catch (RuntimeException e) {
            return; // push not set up on this server
        }
        for (User user : users) {
            if (!blockedUsers.contains(user.getId()) && !user.getDisabled()) {
                firebase.speak(user, event, position);
            }
        }
    }

    private void forwardEvent(Event event, Position position) {
        if (eventForwarder != null) {
            EventData eventData = new EventData();
            eventData.setEvent(event);
            eventData.setPosition(position);
            eventData.setDevice(cacheManager.getObject(Device.class, event.getDeviceId()));
            if (event.getGeofenceId() != 0) {
                eventData.setGeofence(cacheManager.getObject(Geofence.class, event.getGeofenceId()));
            }
            if (event.getMaintenanceId() != 0) {
                eventData.setMaintenance(cacheManager.getObject(Maintenance.class, event.getMaintenanceId()));
            }
            eventForwarder.forward(eventData).exceptionally(throwable -> {
                LOGGER.warn("Event forwarding failed", throwable);
                return null;
            });
        }
    }

    public void updateEvents(Map<Event, Position> events) {
        for (Entry<Event, Position> entry : events.entrySet()) {
            Event event = entry.getKey();
            Position position = entry.getValue();
            try {
                cacheManager.withDevice(event.getDeviceId(), () -> {
                    updateEvent(event, position);
                    return null;
                });
            } catch (Exception e) {
                throw new RuntimeException(e);
            }
        }
    }
}
