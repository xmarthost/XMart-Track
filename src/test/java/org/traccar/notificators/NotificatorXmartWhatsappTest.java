package org.traccar.notificators;

import org.junit.jupiter.api.Test;
import org.traccar.model.Device;
import org.traccar.model.Event;
import org.traccar.model.Position;
import org.traccar.model.User;
import org.traccar.whatsapp.WaTemplates;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

public class NotificatorXmartWhatsappTest {

    @Test
    public void testTitles() {
        assertEquals("🟢 Vehicle started (ACC ON)",
                NotificatorXmartWhatsapp.titleFor(new Event(Event.TYPE_IGNITION_ON, 1)));
        assertEquals("🔴 Vehicle stopped (ACC OFF)",
                NotificatorXmartWhatsapp.titleFor(new Event(Event.TYPE_IGNITION_OFF, 1)));
        Event alarm = new Event(Event.TYPE_ALARM, 1);
        alarm.set(Position.KEY_ALARM, Position.ALARM_VIBRATION);
        assertEquals("🚨 Alarm: vibration", NotificatorXmartWhatsapp.titleFor(alarm));
        assertTrue(NotificatorXmartWhatsapp.titleFor(new Event("somethingNew", 1)).endsWith("somethingNew"));
    }

    @Test
    public void testNumbers() {
        assertEquals(java.util.List.of("923001234567", "923331234567"),
                NotificatorXmartWhatsapp.parseNumbers("+923001234567, 923331234567"));
    }

    @Test
    public void testRecipients() {
        User user = new User();
        user.set(NotificatorXmartWhatsapp.KEY_NUMBERS, "923000000001");
        Device device = new Device();
        assertEquals(List.of(), NotificatorXmartWhatsapp.recipients(device, user));
        device.set(NotificatorXmartWhatsapp.KEY_NUMBERS, "+923000000002");
        assertEquals(List.of("923000000002"), NotificatorXmartWhatsapp.recipients(device, user));
        assertEquals(List.of(), NotificatorXmartWhatsapp.recipients(null, user));
    }

    @Test
    public void testMessageHasMapLinkAndDetails() {
        Position position = new Position();
        position.setLatitude(31.5204);
        position.setLongitude(74.3587);
        position.setSpeed(51.3);
        position.setAddress("Main Boulevard, Gulberg, Lahore");
        String text = NotificatorXmartWhatsapp.compose("LEA-1234", "⚠️ Overspeed", null, "29-12-2026 09:41 PM",
                new Event(Event.TYPE_DEVICE_OVERSPEED, 1), position, false, "");
        assertTrue(text.contains("*LEA-1234*"));
        assertTrue(text.contains("⚡ Speed: 95 km/h"));
        assertTrue(text.contains("📍 Location: Main Boulevard, Gulberg, Lahore"));
        assertTrue(text.contains("🗺️ Google Maps: https://maps.google.com/maps?q=31.520400,74.358700"));
        assertTrue(text.contains("🕒 Time: 29-12-2026 09:41 PM"));
        assertTrue(text.endsWith("_XMart Track_"));

        // offline: the last known place and its link, no speed
        String offline = NotificatorXmartWhatsapp.compose("LEA-1234", "⚪ Device offline", null, "now",
                new Event(Event.TYPE_DEVICE_OFFLINE, 1), position, true, "PK Tracks");
        assertTrue(offline.contains("📍 Last location: Main Boulevard"));
        assertTrue(offline.contains("maps.google.com/maps?q=31.520400,74.358700"));
        assertFalse(offline.contains("Speed"));
        assertTrue(offline.endsWith("_PK Tracks_"));

        String area = NotificatorXmartWhatsapp.compose("LEA-1234", "📥 Entered geofence", "Home", "now",
                new Event(Event.TYPE_GEOFENCE_ENTER, 1), position, false, null);
        assertTrue(area.contains("🏁 Area: Home"));

        // no position at all: no broken link
        Position nowhere = new Position();
        assertEquals("", NotificatorXmartWhatsapp.mapLink(nowhere));
        assertFalse(NotificatorXmartWhatsapp.compose("LEA-1234", "x", null, "now",
                new Event(Event.TYPE_ALARM, 1), nowhere, true, "").contains("maps.google"));
    }

    @Test
    public void testTemplateValuesForEveryAlert() {
        // live bug 2026-12-30: ignition alerts (no alarm) crashed before reaching Chatwoot
        Position position = new Position();
        position.setLatitude(31.5204);
        position.setLongitude(74.3587);
        position.setSpeed(20);
        for (WaTemplates.Template template : WaTemplates.ALL) {
            for (String language : List.of("ur", "en")) {
                for (Position located : java.util.Arrays.asList(position, null)) {
                    Event event = new Event(template.key(), 1);
                    List<String> values = NotificatorXmartWhatsapp.values(template, language, "LE 8720",
                            "30-12-2026 12:51 PM", "Lahore", event, located, null);
                    assertEquals(template.variables().size(), values.size(), template.key());
                    assertTrue(values.stream().allMatch(value -> value != null && !value.isEmpty()), template.key());
                }
            }
        }
        Event alarm = new Event(Event.TYPE_ALARM, 1);
        alarm.set(Position.KEY_ALARM, Position.ALARM_POWER_CUT);
        List<String> values = NotificatorXmartWhatsapp.values(WaTemplates.forEvent(Event.TYPE_ALARM), "en",
                "LE 8720", "now", "Lahore", alarm, position, null);
        assertTrue(values.contains("power cut"), values.toString());
    }

}
