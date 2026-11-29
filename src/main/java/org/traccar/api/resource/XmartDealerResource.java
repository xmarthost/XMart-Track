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
import org.traccar.model.Device;
import org.traccar.model.ManagedUser;
import org.traccar.model.ObjectOperation;
import org.traccar.model.Permission;
import org.traccar.model.Server;
import org.traccar.model.User;
import org.traccar.notificators.XmartAlertSms;
import org.traccar.session.cache.CacheManager;
import org.traccar.sms.XmartSmsManager;
import org.traccar.storage.StorageException;
import org.traccar.storage.query.Columns;
import org.traccar.storage.query.Condition;
import org.traccar.storage.query.Request;

import jakarta.inject.Inject;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.PUT;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import java.util.ArrayList;
import java.util.Date;
import java.util.LinkedHashMap;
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
            List<Long> deviceIds, boolean smsOff) {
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
                          boolean smsEnabled, boolean smsBlocked, boolean smsOff) {
    }

    public record SmsSwitch(boolean enabled) {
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

    @GET
    public Summary get() throws StorageException {
        long userId = getUserId();
        permissionsService.checkManager(userId);
        boolean admin = permissionsService.getUser(userId).getAdministrator();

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
                    user.getUserLimit() != 0, deviceIds, user.getBoolean(XmartAlertSms.KEY_NO_SMS)));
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
        return new Summary(customers, vehicles, smsEnabled,
                self.getBoolean(XmartAlertSms.KEY_NO_SMS), self.getBoolean(XmartAlertSms.KEY_DEALER_SMS_OFF));
    }

}
