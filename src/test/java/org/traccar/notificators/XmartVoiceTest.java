package org.traccar.notificators;

import org.junit.jupiter.api.Test;
import org.traccar.model.Event;
import org.traccar.model.Position;
import org.traccar.model.Server;
import org.traccar.model.User;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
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
        assertTrue(XmartVoice.texts(enter, "LEA-4521", null, "Office").get("ur").contains("جیو فینس آفس میں داخل"));
        String line = XmartVoice.texts(event, "LEA-4521", position, null).get("ur");
        assertTrue(line.contains("گاڑی، ایل اِی اے، چار پانچ دو ایک، ابھی"), line);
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
        assertEquals("ایل اِی اے، ایک نو نو چھ ایک", XmartVoice.spoken("LEA-19961", "ur"));
        assertEquals("Office Car", XmartVoice.spoken("Office Car", "en"));
    }

    @Test
    public void testGeofenceSaysTheNumberOnce() {
        // the owner's geofence is named after the vehicle: the number once, "Area" as a word
        String ur = XmartVoice.texts("geofenceExit", "LEA 19961", 0, 0, "LEA 19961 AREA", null).get("ur");
        assertEquals("توجہ فرمائیں! گاڑی، ایل اِی اے، ایک نو نو چھ ایک، جیو فینس ایریا سے باہر نکل چکی ہے۔", ur);
        assertEquals(1, ur.split("ایک نو نو چھ ایک", -1).length - 1);
        String en = XmartVoice.texts("geofenceEnter", "LEA-19961", 0, 0, "19961 home", null).get("en");
        assertEquals("Attention please. Vehicle L E A, one nine nine six one has entered the geofence home.", en);
        // only the number as the geofence name: nothing left to say
        assertEquals("توجہ فرمائیں! گاڑی، ایل اِی اے، ایک نو نو چھ ایک، جیو فینس سے باہر نکل چکی ہے۔",
                XmartVoice.texts("geofenceExit", "LEA-19961", 0, 0, "LEA19961", null).get("ur"));
        // another place keeps its name; short codes are still spelled
        assertTrue(XmartVoice.texts("geofenceExit", "LEA-19961", 0, 0, "Office DHA", null).get("ur")
                .contains("جیو فینس آفس ڈی ایچ اے سے باہر"));
        assertNull(XmartVoice.placeWithoutVehicle(" ", "LEA-19961"));
    }

    @Test
    public void testSpokenSpeedIsRounded() {
        assertEquals(85, XmartVoice.spokenSpeed(87, 60));
        assertEquals(90, XmartVoice.spokenSpeed(88, 60));
        assertEquals(85, XmartVoice.spokenSpeed(82, 80)); // never "speed 80, limit 80"
        assertEquals(85, XmartVoice.spokenSpeed(84, 80));
        assertEquals(0, XmartVoice.spokenSpeed(0, 0));
        // same sentence (and the same saved sound) for 86, 87 and 88 on a road with limit 60
        assertEquals(XmartVoice.texts("overspeed", "LEA-4521", 86, 60, null, null).get("ur"),
                XmartVoice.texts("overspeed", "LEA-4521", 87, 60, null, null).get("ur"));
        assertTrue(XmartVoice.texts("overspeed", "LEA-4521", 87, 60, null, null).get("ur").contains(" 85 "));
    }

    @Test
    public void testShortAlerts() {
        var on = XmartVoice.texts("ignitionOn", "LEA 19961", 0, 0, null, null);
        assertEquals("اگنیشن آن۔", XmartVoice.pick(on, "ur", true));
        assertEquals("Ignition on.", XmartVoice.pick(on, "en", true));
        assertTrue(XmartVoice.pick(on, "ur", false).contains("ایک نو نو چھ ایک")); // normal: the full sentence
        assertEquals("اگنیشن آف۔", XmartVoice.pick(XmartVoice.texts("ignitionOff", "LEA", 0, 0, null, null), "ur", true));
        assertEquals("Over speed, 85, limit 60.",
                XmartVoice.pick(XmartVoice.texts("overspeed", "LEA", 87, 60, null, null), "en", true));
        assertEquals("Geofence home left.",
                XmartVoice.pick(XmartVoice.texts("geofenceExit", "LEA 19961", 0, 0, "19961 home", null), "en", true));
        // every alert kind has a short form in all three languages
        for (String kind : new String[] {"overspeed", "geofenceEnter", "geofenceExit", "ignitionOn", "ignitionOff",
                "offline", "alarm"}) {
            var texts = XmartVoice.texts(kind, "LEA", 90, 60, "Home", "sos");
            for (String language : new String[] {"ur", "hi", "en"}) {
                assertNotNull(texts.get(language + ".short"), kind + " " + language);
            }
        }
        // the administrator's choice for everyone, the account's own first
        var server = new Server();
        var user = new User();
        assertFalse(XmartVoice.shortStyle(server, user));
        server.set("xm.voice.style", "short");
        assertTrue(XmartVoice.shortStyle(server, user));
        user.set(XmartVoice.KEY_STYLE, "medium");
        assertFalse(XmartVoice.shortStyle(server, user));
    }

}
