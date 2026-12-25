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
import org.traccar.helper.LogAction;
import org.traccar.model.Device;
import org.traccar.model.ManagedUser;
import org.traccar.model.ObjectOperation;
import org.traccar.model.Permission;
import org.traccar.model.User;
import org.traccar.session.ConnectionManager;
import org.traccar.session.cache.CacheManager;
import org.traccar.storage.StorageException;
import org.traccar.storage.query.Columns;
import org.traccar.storage.query.Condition;
import org.traccar.storage.query.Request;

import jakarta.inject.Inject;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.WebApplicationException;
import jakarta.ws.rs.core.Context;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import java.security.SecureRandom;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * XMart customer accounts: a customer links a tracker to their own login with the tracker's IMEI and
 * the 6-digit link code the dealer gives them (shown to the dealer in the app's vehicle settings).
 * When the server allows it ({@code xm.selfLink} server attribute), a tracker that is not on the server
 * yet can be added by the customer with its IMEI alone.
 */
@Path("xmart/link")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class XmartLinkResource extends BaseResource {

    public static final String KEY_LINK_CODE = "xm.linkCode";
    public static final String KEY_SELF_LINK = "xm.selfLink";

    private static final int MAX_FAILURES = 10;
    private static final long FAILURE_WINDOW_MS = 3600_000;
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final Map<Long, Deque<Long>> FAILURES = new ConcurrentHashMap<>();

    @Inject
    private CacheManager cacheManager;

    @Inject
    private ConnectionManager connectionManager;

    @Inject
    private LogAction actionLogger;

    @Context
    private HttpServletRequest request;

    public static class LinkRequest {
        private String uniqueId;
        private String code;
        private String name;

        public String getUniqueId() {
            return uniqueId;
        }

        public void setUniqueId(String uniqueId) {
            this.uniqueId = uniqueId;
        }

        public String getCode() {
            return code;
        }

        public void setCode(String code) {
            this.code = code;
        }

        public String getName() {
            return name;
        }

        public void setName(String name) {
            this.name = name;
        }
    }

    static String cleanId(String value) {
        return value == null ? "" : value.replaceAll("[^0-9A-Za-z]", "");
    }

    static String newCode() {
        return String.format("%06d", RANDOM.nextInt(1_000_000));
    }

    static boolean tooManyFailures(long userId, long now) {
        Deque<Long> list = FAILURES.get(userId);
        if (list == null) {
            return false;
        }
        synchronized (list) {
            while (!list.isEmpty() && now - list.peekFirst() > FAILURE_WINDOW_MS) {
                list.pollFirst();
            }
            return list.size() >= MAX_FAILURES;
        }
    }

    static void addFailure(long userId, long now) {
        Deque<Long> list = FAILURES.computeIfAbsent(userId, k -> new ArrayDeque<>());
        synchronized (list) {
            list.addLast(now);
        }
    }

    private static WebApplicationException error(Response.Status status, String message) {
        return new WebApplicationException(Response.status(status).entity(message).type(MediaType.TEXT_PLAIN).build());
    }

    private Device findDevice(String uniqueId) throws StorageException {
        String stripped = uniqueId.replaceFirst("^0+", "");
        for (String candidate : new String[] {uniqueId, stripped, "0" + stripped}) {
            if (candidate.isEmpty()) {
                continue;
            }
            Device device = storage.getObject(Device.class, new Request(
                    new Columns.All(), new Condition.Equals("uniqueId", candidate)));
            if (device != null) {
                return device;
            }
        }
        return null;
    }

    private int deviceCount(long userId) throws StorageException {
        return storage.getObjects(Device.class, new Request(
                new Columns.Include("id"), new Condition.Permission(User.class, userId, Device.class))).size();
    }

    private void linkToUser(long userId, long deviceId) throws Exception {
        storage.addPermission(new Permission(User.class, userId, Device.class, deviceId));
        cacheManager.invalidatePermission(true, User.class, userId, Device.class, deviceId, true);
        connectionManager.invalidatePermission(true, User.class, userId, Device.class, deviceId, true);
        actionLogger.link(request, userId, User.class, userId, Device.class, deviceId);
    }

    private boolean isDealer(long userId) throws StorageException {
        User user = storage.getObject(User.class, new Request(
                new Columns.Include("administrator", "userLimit"), new Condition.Equals("id", userId)));
        return user != null && !user.getAdministrator() && user.getUserLimit() != 0;
    }

    // dealers see a vehicle only when it is linked to them: a tracker a customer adds is linked to
    // the customer's dealer(s) too
    private void linkToDealers(long customerId, long deviceId) throws Exception {
        for (Permission managed : storage.getPermissions(User.class, 0, ManagedUser.class, customerId)) {
            long dealerId = managed.getOwnerId();
            if (dealerId != customerId && isDealer(dealerId)
                    && storage.getPermissions(User.class, dealerId, Device.class, deviceId).isEmpty()) {
                linkToUser(dealerId, deviceId);
            }
        }
        // and every account above in the dealer chain
        for (long ancestor : XmartHierarchy.ancestors(storage, customerId)) {
            if (storage.getPermissions(User.class, ancestor, Device.class, deviceId).isEmpty()) {
                linkToUser(ancestor, deviceId);
            }
        }
    }

    // a customer who links a dealer's tracker becomes that dealer's customer (shown in the dealer portal)
    private void joinDealers(long customerId, long deviceId) throws Exception {
        for (Permission owner : storage.getPermissions(User.class, 0, Device.class, deviceId)) {
            long dealerId = owner.getOwnerId();
            if (dealerId != customerId && isDealer(dealerId)
                    && storage.getPermissions(User.class, dealerId, ManagedUser.class, customerId).isEmpty()) {
                storage.addPermission(new Permission(User.class, dealerId, ManagedUser.class, customerId));
                cacheManager.invalidatePermission(true, User.class, dealerId, ManagedUser.class, customerId, true);
                actionLogger.link(request, customerId, User.class, dealerId, ManagedUser.class, customerId);
                XmartHierarchy.linkAccount(storage, cacheManager, dealerId, customerId);
            }
        }
    }

    private void saveCode(Device device, String code) throws Exception {
        device.set(KEY_LINK_CODE, code);
        storage.updateObject(device, new Request(
                new Columns.Include("attributes"), new Condition.Equals("id", device.getId())));
        cacheManager.invalidateObject(true, Device.class, device.getId(), ObjectOperation.UPDATE);
    }

    @POST
    public Device link(LinkRequest body) throws Exception {
        long userId = getUserId();
        User user = permissionsService.getUser(userId);
        if (user == null || user.getTemporary() || user.getReadonly()) {
            throw new SecurityException("This login cannot add trackers");
        }
        String uniqueId = cleanId(body.getUniqueId());
        if (uniqueId.length() < 6) {
            throw error(Response.Status.BAD_REQUEST, "Enter the tracker IMEI / ID (printed on the tracker label).");
        }
        long now = System.currentTimeMillis();
        if (tooManyFailures(userId, now)) {
            throw error(Response.Status.TOO_MANY_REQUESTS, "Too many wrong codes. Try again in an hour.");
        }

        Device device = findDevice(uniqueId);
        if (device == null) {
            if (!permissionsService.getServer().getBoolean(KEY_SELF_LINK)) {
                throw error(Response.Status.NOT_FOUND,
                        "This tracker is not on the server yet. Check the IMEI or ask your dealer to add it.");
            }
            permissionsService.checkEdit(userId, Device.class, true, false);
            device = new Device();
            String name = body.getName() != null && !body.getName().isBlank()
                    ? body.getName().trim() : "Vehicle " + uniqueId.substring(Math.max(0, uniqueId.length() - 4));
            device.setName(name);
            device.setUniqueId(uniqueId);
            device.set(KEY_LINK_CODE, newCode());
            device.setId(storage.addObject(device, new Request(new Columns.Exclude("id"))));
            actionLogger.create(request, userId, device);
            linkToUser(userId, device.getId());
            linkToDealers(userId, device.getId());
            return device;
        }

        if (!storage.getPermissions(User.class, userId, Device.class, device.getId()).isEmpty()
                || user.getAdministrator()) {
            return device; // already on this account
        }
        String code = device.getString(KEY_LINK_CODE);
        String given = body.getCode() != null ? body.getCode().trim() : "";
        if (code == null || code.isEmpty() || !code.equals(given)) {
            addFailure(userId, now);
            throw error(Response.Status.FORBIDDEN, "Wrong link code. Ask your dealer for this tracker's link code.");
        }
        if (user.getDeviceLimit() > 0 && deviceCount(userId) >= user.getDeviceLimit()) {
            throw error(Response.Status.FORBIDDEN, "Your account has reached its vehicle limit.");
        }
        String full = XmartHierarchy.limitReached(storage, userId);
        if (full != null) {
            throw error(Response.Status.FORBIDDEN, "The vehicle limit of " + full + " is reached.");
        }
        joinDealers(userId, device.getId());
        linkToUser(userId, device.getId());
        return device;
    }

    @DELETE
    @Path("{deviceId}")
    public Response unlink(@PathParam("deviceId") long deviceId) throws Exception {
        long userId = getUserId();
        if (storage.getPermissions(User.class, userId, Device.class, deviceId).isEmpty()) {
            throw error(Response.Status.NOT_FOUND, "This vehicle is not on your account.");
        }
        storage.removePermission(new Permission(User.class, userId, Device.class, deviceId));
        cacheManager.invalidatePermission(true, User.class, userId, Device.class, deviceId, false);
        connectionManager.invalidatePermission(true, User.class, userId, Device.class, deviceId, false);
        actionLogger.unlink(request, userId, User.class, userId, Device.class, deviceId);
        return Response.noContent().build();
    }

    private Device managedDevice(long deviceId) throws StorageException {
        permissionsService.checkManager(getUserId());
        permissionsService.checkPermission(Device.class, getUserId(), deviceId);
        Device device = storage.getObject(Device.class, new Request(
                new Columns.All(), new Condition.Equals("id", deviceId)));
        if (device == null) {
            throw error(Response.Status.NOT_FOUND, "Vehicle not found.");
        }
        return device;
    }

    @GET
    @Path("code/{deviceId}")
    public Map<String, String> getCode(@PathParam("deviceId") long deviceId) throws Exception {
        Device device = managedDevice(deviceId);
        String code = device.getString(KEY_LINK_CODE);
        if (code == null || code.isEmpty()) {
            code = newCode();
            saveCode(device, code);
        }
        return Map.of("code", code, "uniqueId", device.getUniqueId());
    }

    @POST
    @Path("code/{deviceId}")
    public Map<String, String> regenerateCode(@PathParam("deviceId") long deviceId) throws Exception {
        Device device = managedDevice(deviceId);
        String code = newCode();
        saveCode(device, code);
        return Map.of("code", code, "uniqueId", device.getUniqueId());
    }

}
