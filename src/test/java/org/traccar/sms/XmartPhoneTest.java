package org.traccar.sms;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

public class XmartPhoneTest {

    @Test
    public void testFormats() {
        assertEquals("+923001234567", XmartPhone.international("03001234567"));
        assertEquals("+923001234567", XmartPhone.international("3001234567"));
        assertEquals("+923001234567", XmartPhone.international("923001234567"));
        assertEquals("+923001234567", XmartPhone.international("+92 300 1234567"));
        assertEquals("+923001234567", XmartPhone.international("0092-300-1234567"));
        assertEquals("+447700900123", XmartPhone.international("+44 7700 900123"));
        assertEquals("+923001234567", XmartPhone.pakistaniMobile("0300-1234567"));
        assertNull(XmartPhone.pakistaniMobile("+447700900123"));
        assertNull(XmartPhone.pakistaniMobile("0421234567"));
        assertNull(XmartPhone.international(" "));
    }

}
