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

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.traccar.config.Config;
import org.traccar.config.Keys;
import org.traccar.model.Server;
import org.traccar.model.User;
import org.traccar.notification.NotificatorManager;
import org.traccar.notification.SpeedAlertLimit;
import org.traccar.notificators.NotificatorFirebase;
import org.traccar.notificators.XmartVoice;
import org.traccar.session.cache.CacheManager;

import jakarta.inject.Inject;
import jakarta.inject.Singleton;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;

/**
 * OWNED BY the server-engine agent. Sends one road / owner voice message for a vehicle to the phones of its
 * accounts (Firebase data message, xmKind = "road" or "owner", xmRoadType = feature key), after checking each
 * account's switches (user attributes xm.road.*) and the server's.
 */
@Singleton
public class RoadVoice {

    private static final Logger LOGGER = LoggerFactory.getLogger(RoadVoice.class);

    public static final String KEY_OFF = "xm.road.off";
    /** features off by default that this account switched on (RoadFeature.Use.OPT_IN) */
    public static final String KEY_ON = "xm.road.on";
    public static final String KEY_CAMERA = "xm.road.camera";
    public static final String KEY_FIRST = "xm.road.first";
    public static final String KEY_LEAD = "xm.road.lead";
    public static final String KEY_QUIET = "xm.road.quiet";

    public static final ZoneId ZONE = ZoneId.of("Asia/Karachi");

    /** a late road alert is useless: not delivered after 60 s */
    static final long ROAD_TTL = 60_000;
    static final long OWNER_TTL = 600_000;

    /** an account's road alert settings; off includes the server's switches */
    public record Prefs(String camera, int first, int lead, Set<String> off) {

        public static final Prefs DEFAULT = new Prefs("smart", 3, 45, Set.of());

        public boolean on(RoadFeature feature) {
            return !off.contains(feature.key());
        }
    }

    /** accounts of a vehicle with the same settings (the engine decides once per group) */
    public record Group(Prefs prefs, Set<Long> userIds) {
    }

    private final CacheManager cacheManager;
    private final NotificatorManager notificatorManager;
    private final RoadStore store;
    private final Set<Long> blockedUsers = new HashSet<>();

    @Inject
    public RoadVoice(Config config, CacheManager cacheManager, NotificatorManager notificatorManager,
            RoadStore store) {
        this.cacheManager = cacheManager;
        this.notificatorManager = notificatorManager;
        this.store = store;
        String blocked = config.getString(Keys.NOTIFICATION_BLOCK_USERS);
        if (blocked != null) {
            for (String id : blocked.split(",")) {
                try {
                    blockedUsers.add(Long.parseLong(id.trim()));
                } catch (NumberFormatException ignored) {
                }
            }
        }
    }

    /** for tests (a fake voice) */
    protected RoadVoice() {
        cacheManager = null;
        notificatorManager = null;
        store = null;
    }

    static Set<String> list(String value) {
        Set<String> result = new TreeSet<>();
        if (value != null) {
            for (String item : value.split("[,\\s]+")) {
                if (!item.isEmpty()) {
                    result.add(item);
                }
            }
        }
        return result;
    }

    public static Prefs prefs(User user, Set<String> serverOff) {
        return prefs(user, serverOff, null);
    }

    /**
     * An account's road settings; camera mode, alerts per trip and warning time not set on the account come from
     * the administrator's choice for everyone (server attributes with the same keys), else the defaults.
     */
    /** whether this account does not want this feature (removed ones and opt-in ones not switched on count too) */
    public static boolean userOff(User user, RoadFeature feature) {
        return switch (feature.use()) {
            case REMOVED -> true;
            case OPT_IN -> !list(user.getString(KEY_ON)).contains(feature.key());
            default -> list(user.getString(KEY_OFF)).contains(feature.key());
        };
    }

    public static Prefs prefs(User user, Set<String> serverOff, Server server) {
        Set<String> off = list(user.getString(KEY_OFF));
        for (RoadFeature feature : RoadFeature.values()) {
            if (userOff(user, feature)) {
                off.add(feature.key());
            } else {
                off.remove(feature.key());
            }
        }
        if (serverOff != null) {
            off.addAll(serverOff);
        }
        String camera = setting(user, server, KEY_CAMERA);
        if (!"every".equals(camera) && !"off".equals(camera)) {
            camera = "smart";
        }
        int first = 3;
        int lead = 45;
        try {
            String value = setting(user, server, KEY_FIRST);
            if (value != null) {
                first = Math.max(1, Math.min(5, (int) Math.round(Double.parseDouble(value))));
            }
            value = setting(user, server, KEY_LEAD);
            if (value != null) {
                lead = Math.max(20, Math.min(90, (int) Math.round(Double.parseDouble(value))));
            }
        } catch (NumberFormatException ignored) {
        }
        return new Prefs(camera, first, lead, Set.copyOf(off));
    }

    private static String setting(User user, Server server, String key) {
        String own = user.getString(key);
        if (own != null && !own.isBlank()) {
            return own.trim();
        }
        String all = server != null ? server.getString(key) : null;
        return all != null && !all.isBlank() ? all.trim() : null;
    }

    /** quiet hours "22-06" (Asia/Karachi): true inside them */
    static boolean quiet(String spec, ZonedDateTime time) {
        if (spec == null || !spec.matches("\\s*\\d{1,2}\\s*-\\s*\\d{1,2}\\s*")) {
            return false;
        }
        String[] parts = spec.split("-");
        int start = Integer.parseInt(parts[0].trim()) % 24;
        int end = Integer.parseInt(parts[1].trim()) % 24;
        int hour = time.getHour();
        if (start == end) {
            return false;
        }
        return start < end ? hour >= start && hour < end : hour >= start || hour < end;
    }

    private Set<String> serverOff() {
        try {
            RoadSettings settings = store != null ? store.settings() : null;
            return settings != null && settings.getServerOff() != null ? settings.getServerOff() : Set.of();
        } catch (RuntimeException e) {
            return Set.of();
        }
    }

    /** the vehicle's accounts like NotificationManager: its customers, else every linked account */
    protected List<User> accounts(long deviceId) {
        if (cacheManager == null) {
            return List.of();
        }
        Set<User> linked = cacheManager.getDeviceObjects(deviceId, User.class);
        List<User> owners = new ArrayList<>();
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
        if (owners.isEmpty()) {
            owners.addAll(linked);
        }
        owners.removeIf(user -> user.getDisabled() || blockedUsers.contains(user.getId()));
        return owners;
    }

    /** accounts grouped by their road alert settings (accounts without a road-capable phone are left out) */
    public List<Group> groups(long deviceId) {
        Set<String> serverOff = serverOff();
        Server server = cacheManager != null ? cacheManager.getServer() : null;
        Map<Prefs, Set<Long>> result = new LinkedHashMap<>();
        for (User user : accounts(deviceId)) {
            // only accounts with a phone whose app knows road alerts (see XmartAccountResource.push)
            if (!user.hasAttribute("notificationTokens") || !user.hasAttribute("xm.road.tokens")) {
                continue;
            }
            result.computeIfAbsent(prefs(user, serverOff, server), k -> new TreeSet<>()).add(user.getId());
        }
        List<Group> groups = new ArrayList<>();
        result.forEach((prefs, ids) -> groups.add(new Group(prefs, ids)));
        return groups;
    }

    /**
     * texts: "ur", "hi", "en". mapsUrl: optional Google Maps link (route suggestion), may be null.
     * Returns how many accounts it was sent to.
     */
    public int send(long deviceId, RoadFeature feature, Map<String, String> texts, String mapsUrl) {
        return send(deviceId, feature, texts, mapsUrl, null);
    }

    /**
     * Like send, only to these accounts (null = every account of the vehicle). An id that is not an account of the
     * vehicle (e.g. the administrator testing) is looked up in the cache.
     */
    public int send(long deviceId, RoadFeature feature, Map<String, String> texts, String mapsUrl,
            Collection<Long> userIds) {
        if (texts == null || cacheManager == null) {
            return 0;
        }
        NotificatorFirebase firebase;
        try {
            if (!(notificatorManager.getNotificator("firebase") instanceof NotificatorFirebase found)) {
                return 0;
            }
            firebase = found;
        } catch (RuntimeException e) {
            return 0; // push not set up on this server
        }
        Server server = cacheManager.getServer();
        if (server != null && server.getBoolean(XmartVoice.KEY_SERVER_OFF)) {
            return 0;
        }
        Set<String> serverOff = serverOff();
        if (feature.removed() || serverOff.contains(feature.key())) {
            return 0;
        }
        // speed warnings share the vehicle's speed alert limit (two in 10 minutes, then 15 minutes quiet)
        if ((feature == RoadFeature.ROAD_LIMIT || feature == RoadFeature.MOTORWAY
                || feature == RoadFeature.CAMERA_SPEED)
                && !SpeedAlertLimit.allow(deviceId, System.currentTimeMillis())) {
            return 0;
        }
        List<User> users = accounts(deviceId);
        if (userIds != null) {
            List<User> chosen = new ArrayList<>();
            for (long id : userIds) {
                User user = users.stream().filter(u -> u.getId() == id).findFirst()
                        .orElseGet(() -> cacheManager.getObject(User.class, id));
                if (user != null && !user.getDisabled() && !blockedUsers.contains(id)) {
                    chosen.add(user);
                }
            }
            users = chosen;
        }
        ZonedDateTime now = ZonedDateTime.now(ZONE);
        int count = 0;
        for (User user : users) {
            if (userOff(user, feature)) {
                continue;
            }
            if (!feature.driver() && quiet(user.getString(KEY_QUIET), now)) {
                continue;
            }
            try {
                firebase.speakRoad(user, deviceId, feature.driver() ? "road" : "owner", feature.key(), texts,
                        mapsUrl, feature.driver() ? ROAD_TTL : OWNER_TTL);
                count++;
            } catch (RuntimeException e) {
                LOGGER.warn("Road voice failed", e);
            }
        }
        return count;
    }
}
