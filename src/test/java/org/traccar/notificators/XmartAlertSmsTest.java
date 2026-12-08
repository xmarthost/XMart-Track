package org.traccar.notificators;

import org.junit.jupiter.api.Test;
import org.traccar.model.Device;
import org.traccar.model.User;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;

public class XmartAlertSmsTest {

    @Test
    public void testRecipients() {
        Device device = new Device();
        device.set(NotificatorXmartWhatsapp.KEY_NUMBERS, "+923001234567, +447700900123");
        User user = new User();
        user.setPhone("03451234567 03001234567");
        assertEquals(List.of("+923001234567"), XmartAlertSms.recipients(device, user));
        // the account's own numbers (phone, account list) get no alerts: only the vehicle's numbers
        assertEquals(List.of(), XmartAlertSms.recipients(new Device(), user));
        User account = new User();
        account.set(NotificatorXmartWhatsapp.KEY_NUMBERS, "923331112222");
        assertEquals(List.of(), XmartAlertSms.recipients(new Device(), account));
    }

    @Test
    public void testFill() {
        Map<String, String> values = Map.of("vehicle", "LEA-19", "time", "2026-11-29 10:00:00", "map", "");
        assertEquals("LEA-19: Acc On Alarm :DateTime: 2026-11-29 10:00:00",
                XmartMessages.fill(XmartMessages.defaultText(XmartMessages.SMS, "ignitionOn"), values));
        assertEquals("Hi LEA-19 {unknown}", XmartMessages.fill("Hi {vehicle} {unknown}", values));
    }

}
