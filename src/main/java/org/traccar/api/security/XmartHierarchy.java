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
package org.traccar.api.security;

import org.traccar.model.Device;
import org.traccar.model.ManagedUser;
import org.traccar.model.Permission;
import org.traccar.model.User;
import org.traccar.session.cache.CacheManager;
import org.traccar.storage.Storage;
import org.traccar.storage.StorageException;
import org.traccar.storage.query.Columns;
import org.traccar.storage.query.Condition;
import org.traccar.storage.query.Request;

import java.util.ArrayDeque;
import java.util.Deque;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * XMart account chain: dealer → sub-dealer → customer → sub-customer, any depth.
 * Every account above an account manages it directly (ManagedUser) and has its vehicles (Device permission),
 * so a dealer sees, enters and counts everything under them with the normal Traccar permission checks.
 * A dealer's vehicle limit (deviceLimit above 0) counts the vehicles of their whole chain.
 * Rights on a dealer: {@value #KEY_SUB_DEALERS} (may create dealers under them) and {@value #KEY_SUB_CUSTOMERS}
 * (may let customers have sub-customers; not set = yes). Nobody can give a right they do not have.
 */
public final class XmartHierarchy {

    public static final String KEY_SUB_DEALERS = "xm.rights.subDealers";
    public static final String KEY_SUB_CUSTOMERS = "xm.rights.subCustomers";
    public static final String KEY_SUB_PARENT = "xm.subParent";

    private static final Map<Long, Long> SYNCED = new ConcurrentHashMap<>();
    private static final long SYNC_INTERVAL = 10 * 60 * 1000;

    private XmartHierarchy() {
    }

    public static boolean canCreateDealers(User user) {
        return user != null && (user.getAdministrator() || user.getBoolean(KEY_SUB_DEALERS));
    }

    public static boolean canCreateSubCustomers(User user) {
        if (user == null) {
            return false;
        }
        return user.getAdministrator() || !user.hasAttribute(KEY_SUB_CUSTOMERS) || user.getBoolean(KEY_SUB_CUSTOMERS);
    }

    /** a dealer account (not a customer who only has sub-customers) */
    public static boolean isDealer(User user) {
        return user != null && user.getUserLimit() != 0 && !user.getBoolean(KEY_SUB_PARENT);
    }

    public static Set<Long> managers(Storage storage, long userId) throws StorageException {
        Set<Long> result = new LinkedHashSet<>();
        for (Permission permission : storage.getPermissions(User.class, 0, ManagedUser.class, userId)) {
            if (permission.getOwnerId() != userId) {
                result.add(permission.getOwnerId());
            }
        }
        return result;
    }

    /** every account above (not the administrators: they see everything anyway) */
    public static Set<Long> ancestors(Storage storage, long userId) throws StorageException {
        Set<Long> result = new LinkedHashSet<>();
        Deque<Long> queue = new ArrayDeque<>(managers(storage, userId));
        while (!queue.isEmpty()) {
            long id = queue.poll();
            if (id == userId || !result.add(id)) {
                continue;
            }
            queue.addAll(managers(storage, id));
        }
        result.removeIf(id -> isAdministrator(storage, id));
        return result;
    }

    /** every account below */
    public static Set<Long> descendants(Storage storage, long userId) throws StorageException {
        Set<Long> result = new LinkedHashSet<>();
        Deque<Long> queue = new ArrayDeque<>();
        queue.add(userId);
        while (!queue.isEmpty()) {
            long id = queue.poll();
            for (Permission permission : storage.getPermissions(User.class, id, ManagedUser.class, 0)) {
                long child = permission.getPropertyId();
                if (child != userId && result.add(child)) {
                    queue.add(child);
                }
            }
        }
        return result;
    }

    private static boolean isAdministrator(Storage storage, long userId) {
        try {
            User user = storage.getObject(User.class, new Request(
                    new Columns.Include("administrator"), new Condition.Equals("id", userId)));
            return user == null || user.getAdministrator();
        } catch (StorageException e) {
            return false;
        }
    }

    public static Set<Long> devicesOf(Storage storage, long userId) throws StorageException {
        Set<Long> result = new LinkedHashSet<>();
        for (Permission permission : storage.getPermissions(User.class, userId, Device.class, 0)) {
            result.add(permission.getPropertyId());
        }
        return result;
    }

    /** vehicles of an account and of everything under it */
    public static Set<Long> chainDevices(Storage storage, long userId) throws StorageException {
        Set<Long> result = devicesOf(storage, userId);
        for (long id : descendants(storage, userId)) {
            result.addAll(devicesOf(storage, id));
        }
        return result;
    }

    private static void link(
            Storage storage, CacheManager cacheManager, long ownerId, Class<?> clazz, long propertyId)
            throws StorageException {
        @SuppressWarnings("unchecked")
        var property = (Class<? extends org.traccar.model.BaseModel>) clazz;
        if (storage.getPermissions(User.class, ownerId, property, propertyId).isEmpty()) {
            storage.addPermission(new Permission(User.class, ownerId, property, propertyId));
            if (cacheManager != null) {
                try {
                    cacheManager.invalidatePermission(true, User.class, ownerId, property, propertyId, true);
                } catch (StorageException e) {
                    throw e;
                } catch (Exception e) {
                    throw new StorageException(e);
                }
            }
        }
    }

    /** a new account under managerId: every account above the manager manages it too */
    public static void linkAccount(Storage storage, CacheManager cacheManager, long managerId, long userId)
            throws StorageException {
        for (long ancestor : ancestors(storage, managerId)) {
            if (ancestor != userId) {
                link(storage, cacheManager, ancestor, ManagedUser.class, userId);
            }
        }
    }

    /** a vehicle on an account: every account above has it too */
    public static void linkDevice(Storage storage, CacheManager cacheManager, long userId, long deviceId)
            throws StorageException {
        for (long ancestor : ancestors(storage, userId)) {
            link(storage, cacheManager, ancestor, Device.class, deviceId);
        }
    }

    /**
     * Older accounts (made before the chain was kept): give a manager and every manager under them the accounts
     * and vehicles of their whole chain. Done at most every 10 minutes per account.
     */
    public static void sync(Storage storage, CacheManager cacheManager, long userId) throws StorageException {
        long now = System.currentTimeMillis();
        Long last = SYNCED.get(userId);
        if (last != null && now - last < SYNC_INTERVAL) {
            return;
        }
        SYNCED.put(userId, now);
        Set<Long> managersToSync = new LinkedHashSet<>();
        managersToSync.add(userId);
        for (long id : descendants(storage, userId)) {
            if (!storage.getPermissions(User.class, id, ManagedUser.class, 0).isEmpty()) {
                managersToSync.add(id);
            }
        }
        for (long manager : managersToSync) {
            for (long child : descendants(storage, manager)) {
                link(storage, cacheManager, manager, ManagedUser.class, child);
                for (long deviceId : devicesOf(storage, child)) {
                    link(storage, cacheManager, manager, Device.class, deviceId);
                }
            }
        }
    }

    /** the name of the account whose vehicle limit a new vehicle of userId would pass, else null */
    public static String limitReached(Storage storage, long userId) throws StorageException {
        Set<Long> accounts = new LinkedHashSet<>();
        accounts.add(userId);
        accounts.addAll(ancestors(storage, userId));
        for (long id : accounts) {
            User user = storage.getObject(User.class, new Request(
                    new Columns.Include("name", "administrator", "deviceLimit", "userLimit", "attributes"),
                    new Condition.Equals("id", id)));
            if (user == null || user.getAdministrator() || user.getDeviceLimit() <= 0 || !isDealer(user)) {
                continue;
            }
            if (chainDevices(storage, id).size() >= user.getDeviceLimit()) {
                return user.getName();
            }
        }
        return null;
    }

}
