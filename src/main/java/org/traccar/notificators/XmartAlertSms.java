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

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.traccar.database.StatisticsManager;
import org.traccar.model.Device;
import org.traccar.model.Event;
import org.traccar.model.Geofence;
import org.traccar.model.ManagedUser;
import org.traccar.model.Permission;
import org.traccar.model.Position;
import org.traccar.model.Server;
import org.traccar.model.User;
import org.traccar.notification.MessageException;
import org.traccar.notification.NotificationMessage;
import org.traccar.session.cache.CacheManager;
import org.traccar.sms.SmsManager;
import org.traccar.sms.XmartPhone;
import org.traccar.sms.XmartSmsManager;
import org.traccar.storage.Storage;
import org.traccar.storage.StorageException;
import org.traccar.storage.query.Columns;
import org.traccar.storage.query.Condition;
import org.traccar.storage.query.Request;

import jakarta.inject.Inject;
import jakarta.inject.Singleton;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Predicate;

/**
 * Alert SMS through the SMS gateway (the XMart SMS app or an SMS provider). Recipients are the
 * "WhatsApp &amp; SMS" numbers of the vehicle (or of the account); only
 * Pakistani mobile numbers get an SMS. SMS can be switched off by the administrator for everyone
 * (xm.sms.enabled), by the customer (xm.smsAlertsOff), by the administrator for a dealer or a
 * customer (user attribute xm.rights.noSms)
 * and by a dealer for all of their customers (dealer attribute xm.dealer.smsOff).
 * This is separate from the numbers set inside a tracker by SMS command (SOS / centre numbers).
 */
@Singleton
public class XmartAlertSms {

    private static final Logger LOGGER = LoggerFactory.getLogger(XmartAlertSms.class);

    public static final String KEY_NO_SMS = "xm.rights.noSms";
    public static final String KEY_DEALER_SMS_OFF = "xm.dealer.smsOff";
    public static final String KEY_USER_SMS_OFF = "xm.smsAlertsOff"; // the customer's own choice
    // WhatsApp alerts off for this account; on a dealer also for all of their customers
    public static final String KEY_NO_WHATSAPP = "xm.rights.noWhatsapp";
    private static final long DUPLICATE_WINDOW_MS = 10 * 60 * 1000;

    private final SmsManager smsManager;
    private final CacheManager cacheManager;
    private final Storage storage;
    private final StatisticsManager statisticsManager;
    // a vehicle shared by several users, or with both SMS and WhatsApp alerts, sends one SMS per number
    private final Map<String, Long> recentlySent = new ConcurrentHashMap<>();

    @Inject
    public XmartAlertSms(
            SmsManager smsManager, CacheManager cacheManager, Storage storage, StatisticsManager statisticsManager) {
        this.smsManager = smsManager;
        this.cacheManager = cacheManager;
        this.storage = storage;
        this.statisticsManager = statisticsManager;
    }

    /**
     * The numbers saved on the vehicle (when the tracker is set up); only Pakistani mobile numbers.
     * Account-wide numbers are not used any more: every vehicle has its own numbers.
     */
    static List<String> recipients(Device device, User user) {
        Set<String> all = new LinkedHashSet<>();
        for (String number : NotificatorXmartWhatsapp.recipients(device, user)) {
            String mobile = XmartPhone.pakistaniMobile(number);
            if (mobile != null) {
                all.add(mobile);
            }
        }
        return List.copyOf(all);
    }

    private static boolean off(User user) {
        return user != null && (user.getBoolean(KEY_NO_SMS) || user.getBoolean(KEY_DEALER_SMS_OFF));
    }

    /** false when SMS alerts are switched off for this account, its dealer, or everyone */
    public boolean allowed(User user) {
        Server server = cacheManager.getServer();
        if (server != null && server.hasAttribute(XmartSmsManager.KEY_ENABLED)
                && !server.getBoolean(XmartSmsManager.KEY_ENABLED)) {
            return false;
        }
        if (off(user) || user.getBoolean(KEY_USER_SMS_OFF)) {
            return false;
        }
        return !dealerHas(user, XmartAlertSms::off, "SMS");
    }

    /** false when WhatsApp alerts are switched off for this account or for its dealer */
    public boolean whatsappAllowed(User user) {
        return user == null || !user.getBoolean(KEY_NO_WHATSAPP)
                && !dealerHas(user, manager -> manager.getBoolean(KEY_NO_WHATSAPP), "WhatsApp");
    }

    /**
     * false when a customer the vehicle belongs to (or that customer's dealer) has the alerts switched
     * off: the alert may come from the dealer's or the administrator's own alert settings.
     */
    public boolean allowedForDevice(long deviceId, Predicate<User> allowed) {
        if (deviceId <= 0) {
            return true;
        }
        try {
            for (Permission permission : storage.getPermissions(User.class, 0, Device.class, deviceId)) {
                User owner = cacheManager.getObject(User.class, permission.getOwnerId());
                if (owner == null) {
                    owner = storage.getObject(User.class, new Request(
                            new Columns.All(), new Condition.Equals("id", permission.getOwnerId())));
                }
                if (owner != null && !owner.getAdministrator() && !allowed.test(owner)) {
                    return false;
                }
            }
        } catch (StorageException e) {
            LOGGER.warn("Alert switches of the vehicle's accounts could not be read", e);
        }
        return true;
    }

    /** true when a dealer (not an administrator) managing this account has the switch set */
    private boolean dealerHas(User user, Predicate<User> test, String what) {
        try {
            for (Permission permission : storage.getPermissions(User.class, 0, ManagedUser.class, user.getId())) {
                User manager = storage.getObject(User.class, new Request(
                        new Columns.All(), new Condition.Equals("id", permission.getOwnerId())));
                if (manager != null && !manager.getAdministrator() && test.test(manager)) {
                    return true;
                }
            }
        } catch (StorageException e) {
            LOGGER.warn("{} switch of the dealer could not be read", what, e);
        }
        return false;
    }

    private boolean firstSend(Event event, String number) {
        long now = System.currentTimeMillis();
        recentlySent.values().removeIf(time -> now - time > DUPLICATE_WINDOW_MS);
        String key = event.getDeviceId() + "|" + event.getType() + "|" + event.getString(Position.KEY_ALARM) + "|"
                + (event.getEventTime() != null ? event.getEventTime().getTime() : 0) + "|" + number;
        return recentlySent.putIfAbsent(key, now) == null;
    }

    public String text(User user, NotificationMessage message, Event event, Position position, Device device) {
        Server server = cacheManager.getServer();
        String template = XmartMessages.template(server, XmartMessages.SMS, XmartMessages.typeOf(event));
        if (template == null) {
            return message != null ? message.digest() : event.getType();
        }
        Geofence geofence = event.getGeofenceId() > 0
                ? cacheManager.getObject(Geofence.class, event.getGeofenceId()) : null;
        return XmartMessages.fill(template, XmartMessages.values(server, user, event, position, device, geofence));
    }

    public CompletableFuture<Void> send(User user, NotificationMessage message, Event event, Position position) {
        boolean test = "test".equals(event.getType());
        if (!allowed(user) || !allowedForDevice(event.getDeviceId(), this::allowed)) {
            LOGGER.info("Alert SMS for user {} not sent: SMS is switched off for this account", user.getId());
            return test ? CompletableFuture.failedFuture(new MessageException(
                    "Alert SMS are switched off for this account (by you, your dealer or the admin)"))
                    : CompletableFuture.completedFuture(null);
        }
        Device device = event.getDeviceId() > 0 ? cacheManager.getObject(Device.class, event.getDeviceId()) : null;
        List<String> numbers = recipients(device, user).stream()
                .filter(number -> test || firstSend(event, number))
                .toList();
        if (numbers.isEmpty()) {
            return test ? CompletableFuture.failedFuture(new MessageException(
                    "No Pakistani mobile number saved on this vehicle"))
                    : CompletableFuture.completedFuture(null);
        }
        String text = text(user, message, event, position, device);
        CompletableFuture<?>[] futures = numbers.stream()
                .map(number -> {
                    statisticsManager.registerSms();
                    return smsManager.sendMessage(number, text, false);
                })
                .toArray(CompletableFuture[]::new);
        return CompletableFuture.allOf(futures);
    }

}
