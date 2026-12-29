package org.traccar.whatsapp;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.traccar.model.Event;
import org.traccar.model.User;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

public class WhatsappTest {

    @TempDir
    private Path folder;

    private static User user(long id, boolean dealer) {
        User user = new User();
        user.setId(id);
        user.setUserLimit(dealer ? -1 : 0);
        return user;
    }

    private static WaStore.Account account(long owner, String provider) {
        return new WaStore.Account(owner, new HashMap<>(Map.of("provider", provider)), Map.of(), Map.of());
    }

    @Test
    public void testRouting() throws Exception {
        WaStore store = new WaStore(folder);
        Map<Long, User> users = Map.of(10L, user(10, true), 20L, user(20, true), 30L, user(30, false));
        User own = user(1, false);
        User dealersCustomer = user(2, false);

        // nothing saved yet: everybody keeps XMart Sender as before
        assertEquals("sender", WaRouter.route(store, own, List.of(1L), users::get).provider());
        assertEquals("sender", WaRouter.route(store, dealersCustomer, List.of(2L, 10L), users::get).provider());

        // our official WhatsApp: only our own customers, never a dealer's customers
        store.save(account(0, "official"));
        assertEquals("official", WaRouter.route(store, own, List.of(1L), users::get).provider());
        assertEquals("official", WaRouter.route(store, own, List.of(1L, 30L), users::get).provider());
        WaRouter.Route route = WaRouter.route(store, dealersCustomer, List.of(2L, 10L), users::get);
        assertEquals("sender", route.provider());
        assertEquals(0, route.account().ownerId());

        // the administrator stops XMart Sender for dealers without their own WhatsApp
        WaStore.Account main = account(0, "official");
        main.settings().put("dealersUseSender", "false");
        store.save(main);
        assertNull(WaRouter.route(store, dealersCustomer, List.of(2L, 10L), users::get));
        assertEquals("official", WaRouter.route(store, own, List.of(1L), users::get).provider());

        // a dealer's own setup: their chain uses it; the nearest one wins (sub-dealer 10 under dealer 20)
        store.save(account(20, "official"));
        assertEquals(20, WaRouter.route(store, dealersCustomer, List.of(2L, 10L, 20L), users::get)
                .account().ownerId());
        store.save(account(10, "sender"));
        route = WaRouter.route(store, dealersCustomer, List.of(2L, 10L, 20L), users::get);
        assertEquals("sender", route.provider());
        assertEquals(10, route.account().ownerId());

        // "off" means no WhatsApp for that chain
        store.save(account(10, "off"));
        assertNull(WaRouter.route(store, dealersCustomer, List.of(2L, 10L, 20L), users::get));

        // a new dealer setup starts switched off
        assertEquals("off", new WaStore.Account(5, Map.of(), Map.of(), Map.of()).provider());
    }

    @Test
    public void testSecretsEncrypted() throws Exception {
        WaStore store = new WaStore(folder);
        WaStore.Account main = account(0, "official");
        main.settings().put("metaToken", "EAAG-secret-token");
        main.settings().put("chatwootUrl", "https://chat.example.com");
        store.save(main);
        String file = Files.readString(folder.resolve("account-0.json"));
        assertFalse(file.contains("EAAG-secret-token"));
        assertTrue(file.contains("enc:"));
        assertTrue(file.contains("https://chat.example.com"));

        WaStore again = new WaStore(folder);
        assertEquals("EAAG-secret-token", again.get(0).get("metaToken"));
        assertEquals("official", again.get(0).provider());
    }

    @Test
    public void testLogKeepsOneLinePerMessage() throws Exception {
        WaStore store = new WaStore(folder);
        WaStore.LogEntry entry = new WaStore.LogEntry("r1", 1, "+923001234567", "ignitionOn", "xt_ignition_on",
                "official", "sending", null, null, null);
        store.log(3, entry);
        store.log(3, entry.sent(77L, 5L));
        store.log(3, store.byMessage(3, 77).with("delivered", null));
        assertEquals(1, store.log(3).size());
        assertEquals("delivered", new WaStore(folder).log(3).get(0).status());
    }

    @Test
    public void testSignature() throws Exception {
        String secret = "s3cret";
        String body = "{\"event\":\"message_updated\"}";
        long now = 1_800_000_000_000L;
        String timestamp = String.valueOf(now / 1000);
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        String signature = "sha256=" + HexFormat.of().formatHex(
                mac.doFinal((timestamp + "." + body).getBytes(StandardCharsets.UTF_8)));

        assertTrue(WaOfficial.signatureValid(secret, timestamp, signature, body, now));
        assertFalse(WaOfficial.signatureValid(secret, timestamp, signature, body + " ", now));
        assertFalse(WaOfficial.signatureValid("other", timestamp, signature, body, now));
        assertFalse(WaOfficial.signatureValid(secret, timestamp, signature, body, now + 600_000));
        assertFalse(WaOfficial.signatureValid("", timestamp, signature, body, now));
        assertFalse(WaOfficial.signatureValid(secret, null, signature, body, now));
    }

    @Test
    public void testTemplates() {
        for (WaTemplates.Template template : WaTemplates.ALL) {
            assertTrue(template.name().matches("[a-z0-9_]{1,512}"), template.name());
            assertEquals(template.count(), template.examples().size(), template.name());
            for (String language : List.of("en", "ur")) {
                String body = template.body(language, "PK Tracks");
                assertTrue(body.length() <= 1024, template.name());
                for (int i = 1; i <= template.count(); i++) {
                    assertTrue(body.contains("{{" + i + "}}"), template.name() + " " + language + " " + i);
                }
                assertFalse(body.contains("{{" + (template.count() + 1) + "}}"), template.name());
                // Meta refuses a body that starts or ends with a variable
                assertFalse(body.startsWith("{{") || body.endsWith("}}"), template.name());
                assertFalse(body.contains("{brand}"));
            }
        }
        assertEquals(WaTemplates.ALL.size(), WaTemplates.ALL.stream().map(WaTemplates.Template::name).distinct().count());

        Map<String, Object> request = WaTemplates.metaRequest(
                WaTemplates.forEvent(Event.TYPE_IGNITION_ON), "ur", "PK Tracks");
        assertEquals("xt_ignition_on", request.get("name"));
        assertEquals("UTILITY", request.get("category"));
        assertEquals(3, ((List<?>) request.get("components")).size());
        assertEquals(2, ((List<?>) WaTemplates.metaRequest(
                WaTemplates.forEvent(WaTemplates.CONNECTED), "en", "PK Tracks").get("components")).size());
        assertTrue(WaTemplates.forEvent(WaTemplates.CONNECTED).body("en", "PK Tracks").contains("PK Tracks"));
    }

    @Test
    public void testValues() {
        assertEquals("-", WaTemplates.clean(null));
        assertEquals("-", WaTemplates.clean("  \n "));
        assertEquals("Shop 4, Main Road Lahore", WaTemplates.clean("Shop 4,\n<Main> \"Road\"\t Lahore"));
        assertEquals(1000, WaTemplates.clean("x".repeat(1200)).length());

        WaTemplates.Template template = WaTemplates.forEvent(Event.TYPE_IGNITION_ON);
        String text = WaTemplates.fill(template, "en", "XMart Track", List.of("LEA-1", "10:00", "Lahore"));
        assertTrue(text.contains("*LEA-1*") && text.contains("10:00") && text.contains("Lahore"));
        assertNotNull(WaTemplates.byName("xt_alarm"));
    }

}
