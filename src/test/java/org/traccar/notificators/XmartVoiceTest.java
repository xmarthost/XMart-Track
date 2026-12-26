package org.traccar.notificators;

import org.junit.jupiter.api.Test;
import org.traccar.model.Event;
import org.traccar.model.Position;
import org.traccar.model.Server;
import org.traccar.model.User;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

public class XmartVoiceTest {

    @Test
    public void testTexts() {
        Event event = new Event(Event.TYPE_DEVICE_OVERSPEED, 1);
        event.set(Position.KEY_SPEED_LIMIT, 80 / 1.852);
        Position position = new Position();
        position.setSpeed(95 / 1.852);
        var texts = XmartVoice.texts(event, "LEA-4521", position, null);
        assertTrue(texts.get("ur").contains("95"));
        assertTrue(texts.get("ur").contains("80"));
        assertTrue(texts.get("en").contains("95 kilometres per hour"));

        Event enter = new Event(Event.TYPE_GEOFENCE_ENTER, 1);
        assertTrue(XmartVoice.texts(enter, "LEA-4521", null, "Office").get("ur").contains("جیو فینس، Office، میں داخل"));
        String line = XmartVoice.texts(event, "LEA-4521", position, null).get("ur");
        assertTrue(line.contains("گاڑی، ایل ای اے، چار پانچ دو ایک، ابھی"), line);
        assertFalse(line.contains("-"));

        Event alarm = new Event(Event.TYPE_ALARM, 1);
        alarm.set(Position.KEY_ALARM, Position.ALARM_POWER_CUT);
        assertTrue(XmartVoice.texts(alarm, "X", null, null).get("hi").contains("बिजली कटने"));

        assertNull(XmartVoice.texts(new Event(Event.TYPE_DEVICE_ONLINE, 1), "X", null, null));
    }

    @Test
    public void testWanted() {
        User user = new User();
        Event event = new Event(Event.TYPE_GEOFENCE_EXIT, 1);
        Server server = new Server();
        assertTrue(XmartVoice.wanted(server, user, event)); // nothing chosen: every type is on
        assertTrue(XmartVoice.wanted(server, user, new Event(Event.TYPE_DEVICE_OFFLINE, 1)));
        server.set(XmartVoice.KEY_SERVER_DEFAULT, "ignitionOn");
        assertFalse(XmartVoice.wanted(server, user, event));
        server.set(XmartVoice.KEY_SERVER_DEFAULT, "geofenceExit");
        assertTrue(XmartVoice.wanted(server, user, event)); // the default for everyone
        user.set(XmartVoice.KEY_TYPES, XmartVoice.NONE);
        assertFalse(XmartVoice.wanted(server, user, event)); // switched off by the customer
        user.set(XmartVoice.KEY_TYPES, "overspeed,geofenceExit");
        assertTrue(XmartVoice.wanted(server, user, event));
        assertFalse(XmartVoice.wanted(server, user, new Event(Event.TYPE_IGNITION_ON, 1)));
        server.set(XmartVoice.KEY_SERVER_OFF, true);
        assertFalse(XmartVoice.wanted(server, user, event)); // off for all by the administrator
    }

    @Test
    public void testSpoken() {
        assertEquals("L E A, four five two one", XmartVoice.spoken("LEA-4521", "en"));
        assertEquals("L E A, one nine nine six one", XmartVoice.spoken("LEA19961", "en"));
        assertEquals("L E A, one nine, nine six one", XmartVoice.spoken("LEA-19-961", "en"));
        assertEquals("A D V, zero eight two", XmartVoice.spoken("ADV-082", "en"));
        assertEquals("ایل ای اے، ایک نو نو چھ ایک", XmartVoice.spoken("LEA-19961", "ur"));
        assertEquals("Office Car", XmartVoice.spoken("Office Car", "en"));
    }

}
