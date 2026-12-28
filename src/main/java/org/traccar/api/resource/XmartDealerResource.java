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
package org.traccar.api.resource;

import org.traccar.api.BaseResource;
import org.traccar.api.security.XmartHierarchy;
import org.traccar.model.Device;
import org.traccar.model.ManagedUser;
import org.traccar.model.ObjectOperation;
import org.traccar.model.Permission;
import org.traccar.model.Position;
import org.traccar.model.Server;
import org.traccar.model.User;
import org.traccar.notificators.XmartAlertSms;
import org.traccar.notificators.XmartVoice;
import org.traccar.session.cache.CacheManager;
import org.traccar.sms.XmartSmsManager;
import org.traccar.storage.StorageException;
import org.traccar.storage.query.Columns;
import org.traccar.storage.query.Condition;
import org.traccar.storage.query.Request;

import jakarta.inject.Inject;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.PUT;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import java.util.ArrayList;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * XMart dealer portal: one call with the dealer's customers (and which of the dealer's vehicles each
 * one has) and the dealer's vehicles with their expiry. The administrator gets every account and
 * every vehicle on the server.
 */
@Path("xmart/dealer")
@Produces(MediaType.APPLICATION_JSON)
public class XmartDealerResource extends BaseResource {

    public record CustomerInfo(
            long id, String name, String email, String phone, boolean disabled, boolean dealer,
            List<Long> deviceIds, boolean smsOff, List<Long> parentIds, Long parentId, int deviceLimit,
            boolean subDealers, boolean subCustomers) {
    }

    public record VehicleInfo(
            long id, String name, String uniqueId, String phone, String model, String status,
            Date lastUpdate, Date expirationTime, boolean disabled, List<Long> customerIds) {
    }

    /**
     * smsEnabled: SMS gateway on for the server (admin); smsBlocked: the admin switched SMS off for this
     * dealer; smsOff: the dealer switched SMS off for all of their customers.
     */
    public record Summary(List<CustomerInfo> customers, List<VehicleInfo> vehicles,
                          boolean smsEnabled, boolean smsBlocked, boolean smsOff, Quota quota) {
    }

    /**
     * The signed-in dealer's own rights and vehicle limit: limit (0 or less = no limit) counts the vehicles of
     * the dealer's whole chain (used); canCreateDealers / canGiveSubCustomers: what the dealer may give.
     */
    public record Quota(int limit, int used, boolean canCreateDealers, boolean canGiveSubCustomers) {
    }

    public record SmsSwitch(boolean enabled) {
    }

    /** A customer who has sub-customers: can manage accounts, but is still a customer. */
    public static final String KEY_SUB_PARENT = XmartHierarchy.KEY_SUB_PARENT;

    public record TransferRequest(long userId, List<Long> deviceIds, List<String> imeis) {
    }

    public record TransferResult(List<Long> moved, List<String> notFound) {
    }

    public record SubCustomer(long parentId, long userId) {
    }

    /** every vehicle of the dealer and of all their customers, with the latest positions and owners */
    public record Fleet(List<Device> devices, List<Position> positions, Map<Long, List<Long>> owners,
                        Map<Long, String> names) {
    }

    /**
     * Monitor with "customers' vehicles" switched on: the dealer's own vehicles and every customer's
     * (the administrator: all vehicles on the server), each with its latest position and its customers.
     */
    @GET
    @Path("fleet")
    public Fleet fleet() throws StorageException {
        long userId = getUserId();
        permissionsService.checkManager(userId);
        boolean admin = permissionsService.getUser(userId).getAdministrator();

        Map<Long, Device> devices = new LinkedHashMap<>();
        Map<Long, Position> positions = new LinkedHashMap<>();
        Map<Long, List<Long>> owners = new LinkedHashMap<>();
        if (admin) {
            storage.getObjects(Device.class, new Request(new Columns.All())).forEach(d -> devices.put(d.getId(), d));
            storage.getObjects(Position.class, new Request(new Columns.All(), new Condition.LatestPositions(
                    (Condition) null))).forEach(p -> positions.put(p.getDeviceId(), p));
            for (Permission permission : storage.getPermissions(User.class, Device.class)) {
                owners.computeIfAbsent(permission.getPropertyId(), k -> new ArrayList<>()).add(permission.getOwnerId());
            }
        } else {
            List<Long> accounts = new ArrayList<>();
            accounts.add(userId);
            for (Permission permission : storage.getPermissions(User.class, userId, ManagedUser.class, 0)) {
                accounts.add(permission.getPropertyId());
            }
            for (long account : accounts) {
                var condition = new Condition.Permission(User.class, account, Device.class).excludeGroups();
                storage.getObjects(Device.class, new Request(new Columns.All(), condition))
                        .forEach(d -> devices.putIfAbsent(d.getId(), d));
                storage.getObjects(Position.class, new Request(new Columns.All(), new Condition.LatestPositions(
                        new Condition.Permission(User.class, account, Device.class))))
                        .forEach(p -> positions.putIfAbsent(p.getDeviceId(), p));
                if (account != userId) {
                    for (Permission permission : storage.getPermissions(User.class, account, Device.class, 0)) {
                        owners.computeIfAbsent(permission.getPropertyId(), k -> new ArrayList<>()).add(account);
                    }
                }
            }
        }
        // the administrator's own account is not a "customer" of a vehicle
        owners.values().forEach(list -> list.remove(userId));
        Map<Long, String> names = new LinkedHashMap<>();
        var ownerIds = owners.values().stream().flatMap(List::stream).collect(Collectors.toSet());
        for (User user : storage.getObjects(User.class, new Request(new Columns.Include("id", "name")))) {
            if (ownerIds.contains(user.getId())) {
                names.put(user.getId(), user.getName());
            }
        }
        return new Fleet(List.copyOf(devices.values()), List.copyOf(positions.values()), owners, names);
    }

    /**
     * Vehicles of the dealer's customers. A vehicle a dealer adds for a customer is linked to both accounts,
     * so the app hides these from the dealer's own list (they show with the "customers' vehicles" switch).
     */
    @GET
    @Path("customer-devices")
    public Set<Long> customerDevices() throws StorageException {
        long userId = getUserId();
        if (permissionsService.notAdmin(userId) && permissionsService.getUser(userId).getUserLimit() == 0) {
            return Set.of(); // an ordinary customer has no customers
        }
        boolean admin = !permissionsService.notAdmin(userId);
        Set<Long> own = new LinkedHashSet<>();
        for (Permission permission : storage.getPermissions(User.class, userId, Device.class, 0)) {
            own.add(permission.getPropertyId());
        }
        Set<Long> result = new LinkedHashSet<>();
        if (admin) {
            for (Permission permission : storage.getPermissions(User.class, Device.class)) {
                if (permission.getOwnerId() != userId && own.contains(permission.getPropertyId())) {
                    result.add(permission.getPropertyId());
                }
            }
        } else {
            for (Permission managed : storage.getPermissions(User.class, userId, ManagedUser.class, 0)) {
                for (Permission permission : storage.getPermissions(
                        User.class, managed.getPropertyId(), Device.class, 0)) {
                    if (own.contains(permission.getPropertyId())) {
                        result.add(permission.getPropertyId());
                    }
                }
            }
        }
        return result;
    }

    @Inject
    private CacheManager cacheManager;

    /** a dealer switches alert SMS on or off for themselves and all of their customers */
    @PUT
    @Path("sms")
    @Consumes(MediaType.APPLICATION_JSON)
    public Response sms(SmsSwitch request) throws Exception {
        long userId = getUserId();
        permissionsService.checkManager(userId);
        User user = storage.getObject(User.class, new Request(
                new Columns.All(), new Condition.Equals("id", userId)));
        if (request.enabled()) {
            user.removeAttribute(XmartAlertSms.KEY_DEALER_SMS_OFF);
        } else {
            user.set(XmartAlertSms.KEY_DEALER_SMS_OFF, true);
        }
        storage.updateObject(user, new Request(
                new Columns.Include("attributes"), new Condition.Equals("id", userId)));
        cacheManager.invalidateObject(true, User.class, userId, ObjectOperation.UPDATE);
        return Response.noContent().build();
    }

    /**
     * Transfer Device (like WanWay): the chosen vehicles (by id, or by IMEI typed or scanned) go to one
     * customer or sub-customer. They are taken off the dealer's other customers; the dealer keeps them.
     * Transferring to the dealer's own account puts them back in stock.
     */
    @POST
    @Path("transfer")
    @Consumes(MediaType.APPLICATION_JSON)
    public TransferResult transfer(TransferRequest request) throws Exception {
        long userId = getUserId();
        permissionsService.checkManager(userId);
        boolean admin = permissionsService.getUser(userId).getAdministrator();
        long target = request.userId();
        if (target != userId && !admin
                && storage.getPermissions(User.class, userId, ManagedUser.class, target).isEmpty()) {
            throw new SecurityException("Not your customer");
        }
        List<Device> devices = admin
                ? storage.getObjects(Device.class, new Request(new Columns.All()))
                : storage.getObjects(Device.class, new Request(new Columns.All(),
                        new Condition.Permission(User.class, userId, Device.class).excludeGroups()));
        Map<Long, Device> byId = devices.stream().collect(Collectors.toMap(Device::getId, d -> d));

        Set<Long> wanted = new LinkedHashSet<>();
        List<String> notFound = new ArrayList<>();
        if (request.deviceIds() != null) {
            request.deviceIds().stream().filter(byId::containsKey).forEach(wanted::add);
        }
        if (request.imeis() != null) {
            for (String raw : request.imeis()) {
                String imei = raw == null ? "" : raw.replaceAll("\\D", "");
                if (imei.isEmpty()) {
                    continue;
                }
                List<Device> match = devices.stream().filter(d -> imei.equals(d.getUniqueId())).toList();
                if (match.isEmpty()) {
                    // 12-digit IMEIs: the last 12 digits of a 15-digit one
                    match = devices.stream()
                            .filter(d -> d.getUniqueId() != null && d.getUniqueId().endsWith(imei)).toList();
                }
                if (match.size() == 1) {
                    wanted.add(match.get(0).getId());
                } else {
                    notFound.add(raw);
                }
            }
        }

        // the customers this vehicle can be taken from: the caller's customers (not dealers, not the caller)
        List<User> users = admin
                ? storage.getObjects(User.class, new Request(new Columns.All()))
                : storage.getObjects(User.class, new Request(new Columns.All(),
                        new Condition.Permission(User.class, userId, ManagedUser.class).excludeGroups()));
        Set<Long> customers = users.stream()
                .filter(u -> u.getId() != userId && !u.getAdministrator()
                        && (u.getUserLimit() == 0 || u.getBoolean(KEY_SUB_PARENT)))
                .map(User::getId).collect(Collectors.toSet());

        // the accounts above the target keep the vehicle (they see their whole chain)
        Set<Long> above = XmartHierarchy.ancestors(storage, target);
        List<Long> moved = new ArrayList<>();
        for (long deviceId : wanted) {
            for (Permission permission : storage.getPermissions(User.class, 0, Device.class, deviceId)) {
                long owner = permission.getOwnerId();
                if (owner != target && customers.contains(owner) && !above.contains(owner)) {
                    storage.removePermission(permission);
                    cacheManager.invalidatePermission(true, User.class, owner, Device.class, deviceId, false);
                }
            }
            if (target != userId
                    && storage.getPermissions(User.class, target, Device.class, deviceId).isEmpty()) {
                storage.addPermission(new Permission(User.class, target, Device.class, deviceId));
                cacheManager.invalidatePermission(true, User.class, target, Device.class, deviceId, true);
            }
            if (target != userId) {
                XmartHierarchy.linkDevice(storage, cacheManager, target, deviceId);
            }
            moved.add(deviceId);
        }
        return new TransferResult(moved, notFound);
    }

    /**
     * Sub-customer (like WanWay): the dealer puts one of their customers under another customer, who then
     * sees the sub-customer's vehicles and can enter that account, as a dealer does with theirs.
     */
    @POST
    @Path("sub-customer")
    @Consumes(MediaType.APPLICATION_JSON)
    public Response subCustomer(SubCustomer request) throws Exception {
        long userId = getUserId();
        permissionsService.checkManager(userId);
        if (request.parentId() == request.userId() || request.parentId() == userId) {
            return Response.noContent().build();
        }
        boolean admin = permissionsService.getUser(userId).getAdministrator();
        if (!admin) {
            for (long id : List.of(request.parentId(), request.userId())) {
                if (storage.getPermissions(User.class, userId, ManagedUser.class, id).isEmpty()) {
                    throw new SecurityException("Not your customer");
                }
            }
        }
        User parent = storage.getObject(User.class, new Request(
                new Columns.All(), new Condition.Equals("id", request.parentId())));
        if (parent == null || parent.getAdministrator()) {
            throw new IllegalArgumentException("Customer not found");
        }
        if (!admin && parent.getUserLimit() == 0
                && !XmartHierarchy.canCreateSubCustomers(permissionsService.getUser(userId))) {
            throw new SecurityException("You cannot give sub-customers");
        }
        if (parent.getUserLimit() == 0) {
            // the customer may now manage accounts (their sub-customers)
            // marked so the dealer still lists them as a customer (not as a dealer)
            parent.setUserLimit(-1);
            parent.set(KEY_SUB_PARENT, true);
            storage.updateObject(parent, new Request(
                    new Columns.Include("userLimit", "attributes"), new Condition.Equals("id", parent.getId())));
            cacheManager.invalidateObject(true, User.class, parent.getId(), ObjectOperation.UPDATE);
        }
        if (storage.getPermissions(User.class, parent.getId(), ManagedUser.class, request.userId()).isEmpty()) {
            Permission permission = new Permission(User.class, parent.getId(), ManagedUser.class, request.userId());
            storage.addPermission(permission);
            cacheManager.invalidatePermission(
                    true, User.class, parent.getId(), ManagedUser.class, request.userId(), true);
        }
        XmartHierarchy.linkAccount(storage, cacheManager, parent.getId(), request.userId());
        for (long deviceId : XmartHierarchy.chainDevices(storage, request.userId())) {
            XmartHierarchy.linkDevice(storage, cacheManager, request.userId(), deviceId);
        }
        return Response.noContent().build();
    }

    /**
     * Voice alerts pushed to everyone (administrator): every account's own choice is removed, so all follow the
     * server default (Voice Alerts screen → For all accounts). A customer can still switch it off afterwards.
     */
    @POST
    @Path("voice-reset")
    public Map<String, Integer> voiceReset() throws Exception {
        permissionsService.checkAdmin(getUserId());
        int changed = 0;
        for (User user : storage.getObjects(User.class, new Request(new Columns.All()))) {
            if (user.hasAttribute(XmartVoice.KEY_TYPES) || user.hasAttribute(XmartVoice.KEY_LANGUAGE)
                    || user.hasAttribute(XmartVoice.KEY_VOICE) || user.hasAttribute(XmartVoice.KEY_STYLE)) {
                user.removeAttribute(XmartVoice.KEY_STYLE);
                user.removeAttribute(XmartVoice.KEY_TYPES);
                user.removeAttribute(XmartVoice.KEY_LANGUAGE);
                user.removeAttribute(XmartVoice.KEY_VOICE);
                storage.updateObject(user, new Request(
                        new Columns.Include("attributes"), new Condition.Equals("id", user.getId())));
                cacheManager.invalidateObject(true, User.class, user.getId(), ObjectOperation.UPDATE);
                changed++;
            }
        }
        return Map.of("changed", changed);
    }

    @GET
    public Summary get() throws StorageException {
        long userId = getUserId();
        permissionsService.checkManager(userId);
        boolean admin = permissionsService.getUser(userId).getAdministrator();
        if (!admin) {
            XmartHierarchy.sync(storage, cacheManager, userId);
        }

        List<User> users = admin
                ? storage.getObjects(User.class, new Request(new Columns.All()))
                : storage.getObjects(User.class, new Request(new Columns.All(),
                        new Condition.Permission(User.class, userId, ManagedUser.class).excludeGroups()));
        List<Device> devices = admin
                ? storage.getObjects(Device.class, new Request(new Columns.All()))
                : storage.getObjects(Device.class, new Request(new Columns.All(),
                        new Condition.Permission(User.class, userId, Device.class).excludeGroups()));
        Set<Long> visible = devices.stream().map(Device::getId).collect(Collectors.toSet());

        Map<Long, List<Long>> customersByDevice = new LinkedHashMap<>();
        // sub-customers: which of the listed customers manage each account
        Set<Long> listed = users.stream().map(User::getId).collect(Collectors.toSet());
        Map<Long, List<Long>> parents = new LinkedHashMap<>();
        for (User user : users) {
            if (user.getId() == userId || user.getUserLimit() == 0) {
                continue;
            }
            for (Permission permission : storage.getPermissions(User.class, user.getId(), ManagedUser.class, 0)) {
                if (listed.contains(permission.getPropertyId()) && permission.getPropertyId() != user.getId()) {
                    parents.computeIfAbsent(permission.getPropertyId(), k -> new ArrayList<>()).add(user.getId());
                }
            }
        }
        // the direct parent (tree): of the accounts above, the one deepest in the chain
        Map<Long, Long> parentOf = new LinkedHashMap<>();
        parents.forEach((child, managers) -> managers.stream()
                .max((a, b) -> Integer.compare(
                        parents.getOrDefault(a, List.of()).size(), parents.getOrDefault(b, List.of()).size()))
                .ifPresent(parent -> parentOf.put(child, parent)));
        List<CustomerInfo> customers = new ArrayList<>();
        for (User user : users) {
            if (user.getId() == userId || user.getAdministrator()) {
                continue;
            }
            List<Long> deviceIds = new ArrayList<>();
            for (Permission permission : storage.getPermissions(User.class, user.getId(), Device.class, 0)) {
                if (visible.contains(permission.getPropertyId())) {
                    deviceIds.add(permission.getPropertyId());
                    customersByDevice.computeIfAbsent(permission.getPropertyId(), k -> new ArrayList<>())
                            .add(user.getId());
                }
            }
            customers.add(new CustomerInfo(
                    user.getId(), user.getName(), user.getEmail(), user.getPhone(), user.getDisabled(),
                    user.getUserLimit() != 0 && !user.getBoolean(KEY_SUB_PARENT), deviceIds,
                    user.getBoolean(XmartAlertSms.KEY_NO_SMS),
                    parents.getOrDefault(user.getId(), List.of()), parentOf.get(user.getId()),
                    user.getDeviceLimit(), user.getBoolean(XmartHierarchy.KEY_SUB_DEALERS),
                    XmartHierarchy.canCreateSubCustomers(user)));
        }

        List<VehicleInfo> vehicles = new ArrayList<>();
        for (Device device : devices) {
            vehicles.add(new VehicleInfo(
                    device.getId(), device.getName(), device.getUniqueId(), device.getPhone(), device.getModel(),
                    device.getStatus(), device.getLastUpdate(), device.getExpirationTime(), device.getDisabled(),
                    customersByDevice.getOrDefault(device.getId(), List.of())));
        }
        User self = permissionsService.getUser(userId);
        Server server = cacheManager.getServer();
        boolean smsEnabled = server == null || !server.hasAttribute(XmartSmsManager.KEY_ENABLED)
                || server.getBoolean(XmartSmsManager.KEY_ENABLED);
        Quota quota = new Quota(admin ? 0 : self.getDeviceLimit(), admin ? devices.size() : visible.size(),
                XmartHierarchy.canCreateDealers(self), XmartHierarchy.canCreateSubCustomers(self));
        return new Summary(customers, vehicles, smsEnabled,
                self.getBoolean(XmartAlertSms.KEY_NO_SMS), self.getBoolean(XmartAlertSms.KEY_DEALER_SMS_OFF), quota);
    }

}
