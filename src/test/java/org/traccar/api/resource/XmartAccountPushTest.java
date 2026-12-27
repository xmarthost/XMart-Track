package org.traccar.api.resource;

import org.junit.jupiter.api.Test;
import org.traccar.model.User;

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

}
