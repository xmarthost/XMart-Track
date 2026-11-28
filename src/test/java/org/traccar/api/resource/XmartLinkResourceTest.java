package org.traccar.api.resource;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

public class XmartLinkResourceTest {

    @Test
    public void testCleanId() {
        assertEquals("867857033265879", XmartLinkResource.cleanId(" 8678 5703-3265879 "));
        assertEquals("", XmartLinkResource.cleanId(null));
    }

    @Test
    public void testCode() {
        for (int i = 0; i < 100; i++) {
            assertTrue(XmartLinkResource.newCode().matches("\\d{6}"));
        }
    }

    @Test
    public void testFailureLimit() {
        long user = 987654321L;
        long now = 1_000_000_000L;
        for (int i = 0; i < 9; i++) {
            XmartLinkResource.addFailure(user, now);
        }
        assertFalse(XmartLinkResource.tooManyFailures(user, now));
        XmartLinkResource.addFailure(user, now);
        assertTrue(XmartLinkResource.tooManyFailures(user, now));
        assertFalse(XmartLinkResource.tooManyFailures(user, now + 3600_001));
    }

}
