package org.traccar.api.resource;

import org.junit.jupiter.api.Test;
import org.traccar.model.User;
import org.traccar.notificators.XmartIosPush;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

public class XmartAccountPushTest {

    @Test
    public void testRoadTokensOnlyForNewApps() {
        User owner = new User();
        owner.set("notificationTokens", "old-play-phone");

        // the old Play Store app registers without road: push yes, road alerts no
        assertFalse(XmartAccountResource.applyToken(owner, true, "old-play-phone", false));
        assertNull(owner.getString(XmartAccountResource.ROAD_TOKENS));

        // the new app registers with road
        assertTrue(XmartAccountResource.applyToken(owner, true, "new-apk-phone", true));
        assertEquals("old-play-phone,new-apk-phone", owner.getString("notificationTokens"));
        assertEquals("new-apk-phone", owner.getString(XmartAccountResource.ROAD_TOKENS));
        // the same again changes nothing (no database write)
        assertFalse(XmartAccountResource.applyToken(owner, true, "new-apk-phone", true));

        // the phone goes back to an app without road alerts: taken off the road list
        assertTrue(XmartAccountResource.applyToken(owner, true, "new-apk-phone", false));
        assertNull(owner.getString(XmartAccountResource.ROAD_TOKENS));
        assertTrue(XmartAccountResource.applyToken(owner, true, "new-apk-phone", true));

        // the phone signs in to another account: off this one, push and road
        assertTrue(XmartAccountResource.applyToken(owner, false, "new-apk-phone", true));
        assertEquals("old-play-phone", owner.getString("notificationTokens"));
        assertNull(owner.getString(XmartAccountResource.ROAD_TOKENS));
        User other = new User();
        assertFalse(XmartAccountResource.applyToken(other, false, "old-play-phone", true));
    }

    @Test
    public void testIphoneTokensAndTheirVehicles() {
        User owner = new User();
        // an iPhone that hears vehicles 5 and 7 only
        assertTrue(XmartAccountResource.applyToken(owner, true, "iphone", true, true, List.of(5L, 7L), null));
        assertEquals("iphone", owner.getString(XmartIosPush.TOKENS));
        assertTrue(XmartIosPush.hears(owner, "iphone", 5));
        assertFalse(XmartIosPush.hears(owner, "iphone", 6));
        assertEquals(List.of("iphone"), XmartIosPush.voiceTokens(owner, List.of("iphone", "android"), 7));
        assertEquals(List.of(), XmartIosPush.voiceTokens(owner, List.of("iphone", "android"), 6));
        // same again: nothing changes
        assertFalse(XmartAccountResource.applyToken(owner, true, "iphone", true, true, List.of(5L, 7L), null));
        // every vehicle again
        assertTrue(XmartAccountResource.applyToken(owner, true, "iphone", true, true, null, null));
        assertTrue(XmartIosPush.hears(owner, "iphone", 6));
        // an Android phone is no iPhone
        assertTrue(XmartAccountResource.applyToken(owner, true, "android", true));
        assertFalse(XmartIosPush.isIos(owner, "android"));
        // the iPhone signs in elsewhere: all of it goes
        assertTrue(XmartAccountResource.applyToken(owner, true, "iphone", true, true, List.of(5L), null));
        assertTrue(XmartAccountResource.applyToken(owner, false, "iphone", true, true, null, null));
        assertNull(owner.getString(XmartIosPush.TOKENS));
        assertNull(owner.getString(XmartIosPush.carsKey("iphone")));
        assertEquals("android", owner.getString("notificationTokens"));
    }

    @Test
    public void testVehiclesForPushNotificationsPerPhone() {
        User owner = new User();
        // phone A: only vehicle 5 (Sohail's car); phone B: all
        assertTrue(XmartAccountResource.applyToken(owner, true, "phone-a", true, false, null, List.of(5L)));
        assertTrue(XmartAccountResource.applyToken(owner, true, "phone-b", true, false, null, null));
        assertTrue(XmartIosPush.getsAlerts(owner, "phone-a", 5));
        assertFalse(XmartIosPush.getsAlerts(owner, "phone-a", 6));
        assertTrue(XmartIosPush.getsAlerts(owner, "phone-b", 6));
        // nothing changes on the same choice
        assertFalse(XmartAccountResource.applyToken(owner, true, "phone-a", true, false, null, List.of(5L)));
        // an empty list means all vehicles
        assertTrue(XmartAccountResource.applyToken(owner, true, "phone-a", true, false, null, List.of()));
        assertTrue(XmartIosPush.getsAlerts(owner, "phone-a", 6));
        // phone A signs in to another account: its choice goes from this one
        assertTrue(XmartAccountResource.applyToken(owner, true, "phone-a", true, false, null, List.of(5L, 6L)));
        assertTrue(XmartAccountResource.applyToken(owner, false, "phone-a", true, false, null, null));
        assertNull(owner.getString(XmartIosPush.alertCarsKey("phone-a")));
        assertEquals("phone-b", owner.getString("notificationTokens"));
    }

}
