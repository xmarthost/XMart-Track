package org.traccar.helper.model;

import org.junit.jupiter.api.Test;
import org.traccar.model.Server;
import org.traccar.model.User;

import static org.junit.jupiter.api.Assertions.assertEquals;

public class UserUtilTest {

    @Test
    public void testDefaultTimezoneIsPakistan() {
        Server server = new Server();
        User user = new User();
        assertEquals("Asia/Karachi", UserUtil.getTimezone(server, user).getID());
        user.set("timezone", "Europe/London");
        assertEquals("Europe/London", UserUtil.getTimezone(server, user).getID());
        user.set("timezone", " ");
        assertEquals("Asia/Karachi", UserUtil.getTimezone(server, user).getID());
    }

}
