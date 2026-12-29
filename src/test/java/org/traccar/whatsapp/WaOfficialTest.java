package org.traccar.whatsapp;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.traccar.model.Event;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Chatwoot and Meta answered by a local server: nothing goes to a real WhatsApp. */
public class WaOfficialTest {

    @TempDir
    private Path folder;

    private HttpServer server;
    private String base;
    private final List<String> calls = new CopyOnWriteArrayList<>();
    private final List<String> bodies = new CopyOnWriteArrayList<>();
    private final ObjectMapper mapper = new ObjectMapper();

    private static void answer(HttpExchange exchange, int status, String json) throws IOException {
        byte[] data = json.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().add("Content-Type", "application/json");
        exchange.sendResponseHeaders(status, data.length);
        exchange.getResponseBody().write(data);
        exchange.close();
    }

    @BeforeEach
    public void start() throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", exchange -> {
            String path = exchange.getRequestURI().getPath();
            String query = exchange.getRequestURI().getRawQuery();
            String method = exchange.getRequestMethod();
            String body = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
            calls.add(method + " " + path + (query != null ? "?" + query : ""));
            if (!body.isEmpty()) {
                bodies.add(path + " " + body);
            }
            boolean chatwoot = path.startsWith("/cw/");
            String token = exchange.getRequestHeaders().getFirst(chatwoot ? "api_access_token" : "Authorization");
            if (chatwoot && !"cw-token".equals(token) || !chatwoot && !"Bearer meta-token".equals(token)) {
                answer(exchange, 401, "{\"error\":{\"message\":\"bad token\"}}");
                return;
            }
            switch (method + " " + path) {
                case "GET /cw/api/v1/accounts/1/inboxes/2" -> answer(exchange, 200,
                        "{\"id\":2,\"name\":\"XMart Track\",\"channel_type\":\"Channel::Whatsapp\"}");
                case "GET /cw/api/v1/accounts/1/inboxes/2/message_templates" -> answer(exchange, 200,
                        "[{\"name\":\"xt_ignition_on\",\"language\":\"ur\",\"status\":\"approved\"}]");
                case "GET /cw/api/v1/accounts/1/contacts/search" -> answer(exchange, 200, "{\"payload\":["
                        + "{\"id\":5,\"phone_number\":\"+9230012345670\"},"
                        + "{\"id\":6,\"phone_number\":\"+923001234567\"}]}");
                case "GET /cw/api/v1/accounts/1/contacts/6/conversations" -> answer(exchange, 200, "{\"payload\":["
                        + "{\"id\":9,\"inbox_id\":1,\"status\":\"open\"},"
                        + "{\"id\":11,\"inbox_id\":2,\"status\":\"resolved\"}]}");
                case "POST /cw/api/v1/accounts/1/conversations/11/toggle_status" -> answer(exchange, 200, "{}");
                case "POST /cw/api/v1/accounts/1/conversations/11/messages" -> answer(exchange, 200,
                        "{\"id\":555,\"status\":\"sent\"}");
                case "GET /v23.0/111" -> answer(exchange, 200, "{\"display_phone_number\":\"+92 300 0000000\","
                        + "\"verified_name\":\"XMart Track\",\"quality_rating\":\"GREEN\"}");
                case "GET /v23.0/999/message_templates" -> answer(exchange, 200, "{\"data\":["
                        + "{\"name\":\"xt_alarm\",\"language\":\"ur\",\"status\":\"APPROVED\",\"category\":\"UTILITY\","
                        + "\"id\":\"1\"},{\"name\":\"xt_overspeed\",\"language\":\"ur\",\"status\":\"REJECTED\","
                        + "\"category\":\"UTILITY\",\"rejected_reason\":\"INVALID_FORMAT\",\"id\":\"2\"}]}");
                case "POST /v23.0/999/message_templates" -> answer(exchange, 200,
                        "{\"id\":\"77\",\"status\":\"PENDING\",\"category\":\"UTILITY\"}");
                default -> answer(exchange, 404, "{\"error\":\"not found\"}");
            }
        });
        server.start();
        base = "http://127.0.0.1:" + server.getAddress().getPort();
    }

    @AfterEach
    public void stop() {
        server.stop(0);
    }

    private WaStore.Account account(WaStore store) throws IOException {
        Map<String, String> settings = new HashMap<>();
        settings.put("provider", "official");
        settings.put("chatwootUrl", base + "/cw/");
        settings.put("chatwootAccount", "1");
        settings.put("chatwootInbox", "2");
        settings.put("chatwootToken", "cw-token");
        settings.put("webhookSecret", "hook");
        settings.put("wabaId", "999");
        settings.put("phoneId", "111");
        settings.put("metaToken", "meta-token");
        settings.put("brand", "PK Tracks");
        WaStore.Account account = new WaStore.Account(4, settings, Map.of(), Map.of());
        store.save(account);
        return account;
    }

    private WaOfficial official(WaStore store) {
        WaOfficial official = new WaOfficial(store);
        official.setGraphBase(base + "/");
        return official;
    }

    @Test
    public void testConnectionTests() throws Exception {
        WaStore store = new WaStore(folder);
        WaOfficial official = official(store);
        WaStore.Account account = account(store);
        assertTrue(official.testChatwoot(account).contains("XMart Track"));
        assertTrue(official.testMeta(account).contains("GREEN"));

        Map<String, String> wrong = new HashMap<>(account.settings());
        wrong.put("metaToken", "nope");
        IOException error = assertThrows(IOException.class,
                () -> official.testMeta(new WaStore.Account(4, wrong, Map.of(), Map.of())));
        assertTrue(error.getMessage().contains("bad token"));

        Map<String, String> empty = new HashMap<>(Map.of("provider", "official"));
        error = assertThrows(IOException.class,
                () -> official.testChatwoot(new WaStore.Account(4, empty, Map.of(), Map.of())));
        assertTrue(error.getMessage().startsWith("Fill in first"));
    }

    @Test
    public void testSubmitOnlyMissingTemplates() throws Exception {
        WaStore store = new WaStore(folder);
        WaOfficial official = official(store);
        List<WaOfficial.TemplateResult> results = official.submitMissing(account(store));
        assertEquals(WaTemplates.ALL.size(), results.size());
        // xt_alarm and xt_overspeed exist already: the other nine are sent
        long posted = calls.stream().filter(c -> c.equals("POST /v23.0/999/message_templates")).count();
        assertEquals(WaTemplates.ALL.size() - 2, posted);
        WaStore.TemplateState rejected = store.get(4).templates().get("xt_overspeed|ur");
        assertEquals("REJECTED", rejected.status());
        assertEquals("INVALID_FORMAT", rejected.reason());
        assertEquals("PENDING", store.get(4).templates().get("xt_ignition_on|ur").status());

        JsonNode request = mapper.readTree(bodies.stream()
                .filter(b -> b.contains("xt_ignition_on")).findFirst().orElseThrow().split(" ", 2)[1]);
        assertEquals("ur", request.path("language").asText());
        assertEquals("PK Tracks", request.path("components").get(1).path("text").asText());
        assertEquals("URL", request.path("components").get(2).path("buttons").get(0).path("type").asText());
    }

    @Test
    public void testSendAndDeliveryTicks() throws Exception {
        WaStore store = new WaStore(folder);
        WaOfficial official = official(store);
        WaStore.Account account = account(store);
        WaTemplates.Template template = WaTemplates.forEvent(Event.TYPE_IGNITION_ON);
        WaStore.LogEntry entry = official.send(account, "+923001234567", Event.TYPE_IGNITION_ON, template,
                List.of("LEA-1234", "29-12-2026 09:41 AM", "Gulberg <Lahore>\n"), "31.5,74.3")
                .get(20, TimeUnit.SECONDS);
        assertEquals("queued", entry.status());
        assertEquals(555L, entry.messageId());
        // the exact number (not the longer one the search also found), its inbox-2 conversation reopened
        assertTrue(calls.contains("POST /cw/api/v1/accounts/1/conversations/11/toggle_status"));
        assertFalse(calls.stream().anyMatch(c -> c.contains("/contacts/5/")));

        JsonNode message = mapper.readTree(bodies.stream()
                .filter(b -> b.startsWith("/cw/api/v1/accounts/1/conversations/11/messages"))
                .findFirst().orElseThrow().split(" ", 2)[1]);
        JsonNode params = message.path("template_params");
        assertEquals("xt_ignition_on", params.path("name").asText());
        assertEquals("Gulberg Lahore", params.path("processed_params").path("body").path("3").asText());
        assertEquals("31.5,74.3", params.path("processed_params").path("buttons").get(0).path("parameter").asText());
        assertFalse(message.has("source_id"));
        assertTrue(message.path("content").asText().contains("LEA-1234"));

        // the same number again: saved conversation, no new search
        int searches = (int) calls.stream().filter(c -> c.contains("/contacts/search")).count();
        official.send(account, "+923001234567", Event.TYPE_IGNITION_ON, template,
                List.of("LEA-1234", "now", "-"), null).get(20, TimeUnit.SECONDS);
        assertEquals(searches, calls.stream().filter(c -> c.contains("/contacts/search")).count());

        // webhook from another inbox: ignored; from ours: delivered
        official.webhook(account, "{\"event\":\"message_updated\",\"id\":555,\"status\":\"read\",\"inbox\":{\"id\":1}}");
        official.webhook(account, "{\"event\":\"message_updated\",\"id\":555,\"status\":\"delivered\","
                + "\"inbox\":{\"id\":2}}");
        String status = "";
        for (int i = 0; i < 50 && !"delivered".equals(status); i++) {
            Thread.sleep(100);
            status = store.byMessage(4, 555).status();
        }
        assertEquals("delivered", status);
    }

    @Test
    public void testTemplateNotApprovedIsNotSent() throws Exception {
        WaStore store = new WaStore(folder);
        WaOfficial official = official(store);
        WaStore.Account account = account(store);
        var future = official.send(account, "+923001234567", Event.TYPE_ALARM, WaTemplates.forEvent(Event.TYPE_ALARM),
                List.of("LEA-1234", "power cut", "now", "-"), null);
        assertThrows(Exception.class, () -> future.get(20, TimeUnit.SECONDS));
        assertEquals("failed", store.log(4).get(0).status());
        assertTrue(store.log(4).get(0).error().contains("not approved"));
        assertFalse(calls.stream().anyMatch(c -> c.endsWith("/messages")));
    }

}
