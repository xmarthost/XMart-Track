package org.traccar.notificators;

import org.junit.jupiter.api.Test;
import org.traccar.model.Event;
import org.traccar.model.Position;

import java.util.Date;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

public class NotificatorFirebaseVoiceTest {

    private static Event event(String type, long time) {
        Event event = new Event(type, 7);
        event.setEventTime(new Date(time));
        return event;
    }

    @Test
    public void testOnlyFreshAlertsAreSpoken() {
        long now = 1_800_000_000_000L;
        assertTrue(NotificatorFirebase.freshForVoice(event(Event.TYPE_IGNITION_OFF, now - 5_000), now));
        // tracker clock a little ahead
        assertTrue(NotificatorFirebase.freshForVoice(event(Event.TYPE_IGNITION_OFF, now + 60_000), now));
        // late data (e.g. the tracker sends saved points after reconnecting): not spoken
        assertFalse(NotificatorFirebase.freshForVoice(event(Event.TYPE_IGNITION_OFF, now - 2 * 60_000), now));
    }

    @Test
    public void testAlertWithoutGpsFixIsSpoken() {
        long now = 1_800_000_000_000L;
        // engine started in a garage: no GPS fix, the tracker repeats the time of its last fix (3 hours ago)
        Position position = new Position("gt06");
        position.setValid(false);
        position.setDeviceTime(new Date(now - 3 * 3600_000L));
        position.setServerTime(new Date(now - 2_000));
        Event event = event(Event.TYPE_IGNITION_ON, now - 3 * 3600_000L);
        assertTrue(NotificatorFirebase.freshForVoice(event, position, now));
        // stored data sent later: not spoken
        position.set(Position.KEY_ARCHIVE, true);
        assertFalse(NotificatorFirebase.freshForVoice(event, position, now));
        // a valid GPS time 2 minutes old (data sent late): not spoken
        Position late = new Position("gt06");
        late.setValid(true);
        late.setServerTime(new Date(now));
        assertFalse(NotificatorFirebase.freshForVoice(event(Event.TYPE_IGNITION_ON, now - 120_000), late, now));
        assertTrue(NotificatorFirebase.freshForVoice(event(Event.TYPE_IGNITION_ON, now - 5_000), late, now));
    }

    @Test
    public void testSameAlertNotSpokenTwice() {
        long now = 1_800_000_000_000L;
        Map<String, Long> last = new ConcurrentHashMap<>();
        assertTrue(NotificatorFirebase.firstVoice(last, 1, event(Event.TYPE_IGNITION_OFF, now), now));
        assertFalse(NotificatorFirebase.firstVoice(last, 1, event(Event.TYPE_IGNITION_OFF, now), now + 20_000));
        // another alert, another account: spoken
        assertTrue(NotificatorFirebase.firstVoice(last, 1, event(Event.TYPE_IGNITION_ON, now), now + 20_000));
        assertTrue(NotificatorFirebase.firstVoice(last, 2, event(Event.TYPE_IGNITION_OFF, now), now + 20_000));
        // a minute later the vehicle really went off again
        assertTrue(NotificatorFirebase.firstVoice(last, 1, event(Event.TYPE_IGNITION_OFF, now), now + 61_000));
    }

}
