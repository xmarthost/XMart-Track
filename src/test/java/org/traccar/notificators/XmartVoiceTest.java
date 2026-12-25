package org.traccar.notificators;

import org.junit.jupiter.api.Test;
import org.traccar.model.Event;
import org.traccar.model.Position;
import org.traccar.model.User;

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
        assertTrue(XmartVoice.texts(enter, "LEA-4521", null, "Office").get("ur").contains("Office میں داخل"));

        Event alarm = new Event(Event.TYPE_ALARM, 1);
        alarm.set(Position.KEY_ALARM, Position.ALARM_POWER_CUT);
        assertTrue(XmartVoice.texts(alarm, "X", null, null).get("hi").contains("बिजली कटने"));

        assertNull(XmartVoice.texts(new Event(Event.TYPE_DEVICE_ONLINE, 1), "X", null, null));
    }

    @Test
    public void testWanted() {
        User user = new User();
        Event event = new Event(Event.TYPE_GEOFENCE_EXIT, 1);
        assertFalse(XmartVoice.wanted(user, event));
        user.set(XmartVoice.KEY_TYPES, "overspeed,geofenceExit");
        assertTrue(XmartVoice.wanted(user, event));
        assertFalse(XmartVoice.wanted(user, new Event(Event.TYPE_IGNITION_ON, 1)));
    }

}
