package org.traccar.api.security;

import org.junit.jupiter.api.Test;
import org.traccar.model.Device;
import org.traccar.model.ManagedUser;
import org.traccar.model.Permission;
import org.traccar.model.User;
import org.traccar.storage.MemoryStorage;
import org.traccar.storage.query.Columns;
import org.traccar.storage.query.Request;

import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

public class XmartHierarchyTest {

    private final MemoryStorage storage = new MemoryStorage();

    private long user(String name, int userLimit, int deviceLimit) throws Exception {
        User user = new User();
        user.setName(name);
        user.setUserLimit(userLimit);
        user.setDeviceLimit(deviceLimit);
        long id = storage.addObject(user, new Request(new Columns.Exclude("id")));
        user.setId(id);
        return id;
    }

    private long device() throws Exception {
        Device device = new Device();
        long id = storage.addObject(device, new Request(new Columns.Exclude("id")));
        device.setId(id);
        return id;
    }

    private void manage(long manager, long account) throws Exception {
        storage.addPermission(new Permission(User.class, manager, ManagedUser.class, account));
        XmartHierarchy.linkAccount(storage, null, manager, account);
    }

    private void own(long account, long deviceId) throws Exception {
        storage.addPermission(new Permission(User.class, account, Device.class, deviceId));
        XmartHierarchy.linkDevice(storage, null, account, deviceId);
    }

    @Test
    public void testChain() throws Exception {
        long dealer = user("Dealer", -1, 3);
        long subDealer = user("Sub dealer", -1, -1);
        long customer = user("Customer", -1, 0);
        long subCustomer = user("Sub customer", 0, -1);
        manage(dealer, subDealer);
        manage(subDealer, customer);
        manage(customer, subCustomer);

        assertEquals(Set.of(customer, subDealer, dealer), XmartHierarchy.ancestors(storage, subCustomer));
        assertFalse(storage.getPermissions(User.class, dealer, ManagedUser.class, subCustomer).isEmpty());

        own(subCustomer, device());
        own(subDealer, device());
        assertEquals(2, XmartHierarchy.chainDevices(storage, dealer).size());
        assertEquals(1, XmartHierarchy.devicesOf(storage, customer).size());
        assertNull(XmartHierarchy.limitReached(storage, subCustomer));

        own(customer, device());
        assertEquals("Dealer", XmartHierarchy.limitReached(storage, subCustomer));
        assertEquals("Dealer", XmartHierarchy.limitReached(storage, subDealer));
    }

    @Test
    public void testSyncOldAccounts() throws Exception {
        long dealer = user("Dealer", -1, -1);
        long customer = user("Customer", -1, 0);
        long subCustomer = user("Sub customer", 0, 0);
        storage.addPermission(new Permission(User.class, dealer, ManagedUser.class, customer));
        storage.addPermission(new Permission(User.class, customer, ManagedUser.class, subCustomer));
        long deviceId = device();
        storage.addPermission(new Permission(User.class, subCustomer, Device.class, deviceId));

        XmartHierarchy.sync(storage, null, dealer);
        assertTrue(XmartHierarchy.devicesOf(storage, dealer).contains(deviceId));
        assertTrue(XmartHierarchy.devicesOf(storage, customer).contains(deviceId));
        assertFalse(storage.getPermissions(User.class, dealer, ManagedUser.class, subCustomer).isEmpty());
    }

    @Test
    public void testRights() {
        User dealer = new User();
        dealer.setUserLimit(-1);
        assertFalse(XmartHierarchy.canCreateDealers(dealer));
        assertTrue(XmartHierarchy.canCreateSubCustomers(dealer));
        dealer.set(XmartHierarchy.KEY_SUB_DEALERS, true);
        dealer.set(XmartHierarchy.KEY_SUB_CUSTOMERS, false);
        assertTrue(XmartHierarchy.canCreateDealers(dealer));
        assertFalse(XmartHierarchy.canCreateSubCustomers(dealer));
    }

}
