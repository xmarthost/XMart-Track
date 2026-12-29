/*
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
package org.traccar.whatsapp;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.NullNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import jakarta.inject.Inject;
import jakarta.inject.Singleton;
import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.Duration;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ThreadFactory;
import java.util.concurrent.TimeUnit;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/**
 * Official WhatsApp (Meta WhatsApp Business API) for one account's setup: templates are created and their
 * approval read through Meta's Graph API; messages go out through Chatwoot (so they show in the inbox), and
 * Chatwoot's webhook brings back sent / delivered / read / failed. All network work runs on this class's own
 * threads, never on the tracking or web threads.
 */
@Singleton
public class WaOfficial {

    private static final Logger LOGGER = LoggerFactory.getLogger(WaOfficial.class);

    private static final int ATTEMPTS = 5;
    private static final long TEMPLATE_CACHE_MS = 10 * 60 * 1000;
    private static final long QUEUED_RECHECK_MS = 10 * 60 * 1000;
    private static final long WEBHOOK_MAX_AGE_S = 300;

    /** what a call answered: HTTP status and the JSON body (NullNode when none) */
    public record Answer(int status, JsonNode body) {
        public boolean ok() {
            return status / 100 == 2;
        }

        public String error() {
            JsonNode error = body.path("error");
            if (error.isObject()) {
                String text = error.path("error_user_msg").asText(error.path("message").asText(""));
                return text.isEmpty() ? error.toString() : text;
            }
            if (body.has("message")) {
                return body.path("message").asText();
            }
            return "HTTP " + status + (body.isMissingNode() || body.isNull() ? "" : ": " + shorten(body.toString()));
        }
    }

    /** a template's state after submitting or reading it */
    public record TemplateResult(String name, String language, String status, String detail) {
    }

    private final WaStore store;
    private final ObjectMapper mapper = new ObjectMapper();
    private final HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
    private final ExecutorService sender = Executors.newFixedThreadPool(2, daemon("whatsapp-send"));
    private final ScheduledExecutorService timer = Executors.newSingleThreadScheduledExecutor(daemon("whatsapp-timer"));
    /** owner -> (name|language -> status) as Chatwoot lists them, and when that was read */
    private final Map<Long, Map<String, String>> chatwootTemplates = new ConcurrentHashMap<>();
    private final Map<Long, Long> chatwootTemplatesRead = new ConcurrentHashMap<>();

    @Inject
    public WaOfficial(WaStore store) {
        this.store = store;
        timer.scheduleWithFixedDelay(this::housekeeping, 5, 5, TimeUnit.MINUTES);
    }

    private static ThreadFactory daemon(String name) {
        return runnable -> {
            Thread thread = new Thread(runnable, name);
            thread.setDaemon(true);
            return thread;
        };
    }

    static String shorten(String text) {
        return text.length() > 300 ? text.substring(0, 300) + "…" : text;
    }

    // ---- HTTP

    Answer call(String method, String url, Map<String, String> headers, Object body)
            throws IOException, InterruptedException {
        IOException last = null;
        for (int attempt = 1; attempt <= ATTEMPTS; attempt++) {
            try {
                HttpRequest.Builder request = HttpRequest.newBuilder(URI.create(url))
                        .timeout(Duration.ofSeconds(30))
                        .header("Accept", "application/json");
                headers.forEach(request::header);
                if (body != null) {
                    request.header("Content-Type", "application/json")
                            .method(method, HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(body)));
                } else {
                    request.method(method, HttpRequest.BodyPublishers.noBody());
                }
                HttpResponse<String> response = client.send(request.build(), HttpResponse.BodyHandlers.ofString());
                JsonNode json = NullNode.getInstance();
                if (response.body() != null && !response.body().isBlank()) {
                    try {
                        json = mapper.readTree(response.body());
                    } catch (IOException e) {
                        json = mapper.getNodeFactory().textNode(shorten(response.body()));
                    }
                }
                int status = response.statusCode();
                // only busy / server errors are tried again; another 4xx will not get better
                if ((status == 429 || status >= 500) && attempt < ATTEMPTS && body == null) {
                    Thread.sleep(1000L << attempt);
                    continue;
                }
                return new Answer(status, json);
            } catch (IOException e) {
                last = e;
                // a POST that timed out may have been created: the caller checks before sending again
                if (body != null || attempt == ATTEMPTS) {
                    break;
                }
                Thread.sleep(1000L << attempt);
            }
        }
        throw last != null ? last : new IOException("No answer");
    }

    /** Meta's address; tests point it to a local server */
    private String graphBase = "https://graph.facebook.com/";

    void setGraphBase(String graphBase) {
        this.graphBase = graphBase;
    }

    private String graph(WaStore.Account account) {
        return graphBase + account.get("graphVersion", "v23.0").replaceAll("[^A-Za-z0-9.]", "");
    }

    private static Map<String, String> meta(WaStore.Account account) {
        return Map.of("Authorization", "Bearer " + account.get("metaToken"));
    }

    private static String chatwoot(WaStore.Account account) {
        return account.get("chatwootUrl").replaceAll("/+$", "") + "/api/v1/accounts/" + account.get("chatwootAccount");
    }

    private static Map<String, String> agent(WaStore.Account account) {
        return Map.of("api_access_token", account.get("chatwootToken"));
    }

    // ---- tests (admin page buttons)

    public String testChatwoot(WaStore.Account account) throws IOException, InterruptedException {
        require(account, "chatwootUrl", "chatwootAccount", "chatwootInbox", "chatwootToken");
        Answer answer = call("GET", chatwoot(account) + "/inboxes/" + account.get("chatwootInbox"),
                agent(account), null);
        if (!answer.ok()) {
            throw new IOException("Chatwoot: " + answer.error());
        }
        return "Chatwoot OK: inbox \"" + answer.body().path("name").asText("?") + "\" ("
                + answer.body().path("channel_type").asText("") + ")";
    }

    public String testMeta(WaStore.Account account) throws IOException, InterruptedException {
        require(account, "phoneId", "metaToken");
        Answer answer = call("GET", graph(account) + "/" + account.get("phoneId")
                + "?fields=display_phone_number,verified_name,quality_rating", meta(account), null);
        if (!answer.ok()) {
            throw new IOException("Meta: " + answer.error());
        }
        JsonNode body = answer.body();
        return "Meta OK: " + body.path("display_phone_number").asText("?")
                + " \"" + body.path("verified_name").asText("") + "\", quality "
                + body.path("quality_rating").asText("unknown");
    }

    private static void require(WaStore.Account account, String... keys) throws IOException {
        List<String> missing = new ArrayList<>();
        for (String key : keys) {
            if (account.get(key).isEmpty()) {
                missing.add(key);
            }
        }
        if (!missing.isEmpty()) {
            throw new IOException("Fill in first: " + String.join(", ", missing));
        }
    }

    // ---- templates (Meta)

    public static String templateKey(String name, String language) {
        return name + "|" + language;
    }

    /** reads every template of the account's WhatsApp Business Account from Meta and saves their status */
    public Map<String, WaStore.TemplateState> syncTemplates(WaStore.Account account)
            throws IOException, InterruptedException {
        require(account, "wabaId", "metaToken");
        Map<String, WaStore.TemplateState> result = new LinkedHashMap<>();
        String url = graph(account) + "/" + account.get("wabaId")
                + "/message_templates?limit=100&fields=name,language,status,category,rejected_reason";
        long now = System.currentTimeMillis();
        for (int page = 0; url != null && page < 20; page++) {
            Answer answer = call("GET", url, meta(account), null);
            if (!answer.ok()) {
                throw new IOException("Meta: " + answer.error());
            }
            for (JsonNode item : answer.body().path("data")) {
                String reason = item.path("rejected_reason").asText("");
                result.put(templateKey(item.path("name").asText(), item.path("language").asText()),
                        new WaStore.TemplateState(item.path("status").asText(), item.path("category").asText(),
                                "NONE".equals(reason) ? "" : reason, item.path("id").asText(""), now));
            }
            JsonNode next = answer.body().path("paging").path("next");
            url = next.isTextual() ? next.asText() : null;
        }
        // XMart Track's own templates first; others on this WhatsApp account are kept too (shown as they are)
        store.saveTemplates(account.ownerId(), result);
        return result;
    }

    /**
     * Sends every XMart Track template that Meta does not have yet (in the account's language) for approval.
     * One that exists already is not sent again (a new wording needs a new name).
     */
    public List<TemplateResult> submitMissing(WaStore.Account account) throws IOException, InterruptedException {
        Map<String, WaStore.TemplateState> known = new LinkedHashMap<>(syncTemplates(account));
        List<TemplateResult> results = new ArrayList<>();
        String language = account.language();
        for (WaTemplates.Template template : WaTemplates.ALL) {
            String key = templateKey(template.name(), language);
            if (known.containsKey(key)) {
                results.add(new TemplateResult(template.name(), language, known.get(key).status(), "already there"));
                continue;
            }
            Answer answer = call("POST", graph(account) + "/" + account.get("wabaId") + "/message_templates",
                    meta(account), WaTemplates.metaRequest(template, language, account.brand()));
            if (answer.ok()) {
                String status = answer.body().path("status").asText("PENDING");
                known.put(key, new WaStore.TemplateState(status, answer.body().path("category").asText("UTILITY"),
                        "", answer.body().path("id").asText(""), System.currentTimeMillis()));
                results.add(new TemplateResult(template.name(), language, status, "submitted"));
            } else {
                results.add(new TemplateResult(template.name(), language, "ERROR", answer.error()));
            }
        }
        store.saveTemplates(account.ownerId(), known);
        return results;
    }

    // ---- Chatwoot's own template list (it must know a template before it can send it with its values)

    private String chatwootStatus(WaStore.Account account, String name, String language)
            throws IOException, InterruptedException {
        long owner = account.ownerId();
        Long read = chatwootTemplatesRead.get(owner);
        String key = templateKey(name, language);
        Map<String, String> list = chatwootTemplates.get(owner);
        if (read == null || System.currentTimeMillis() - read > TEMPLATE_CACHE_MS || list == null
                || !"APPROVED".equals(list.get(key))) {
            Answer answer = call("GET", chatwoot(account) + "/inboxes/" + account.get("chatwootInbox")
                    + "/message_templates", agent(account), null);
            if (!answer.ok()) {
                throw new IOException("Chatwoot templates: " + answer.error());
            }
            list = new ConcurrentHashMap<>();
            JsonNode items = answer.body().isArray() ? answer.body() : answer.body().has("payload")
                    ? answer.body().path("payload") : answer.body().path("data");
            for (JsonNode item : items) {
                list.put(templateKey(item.path("name").asText(), item.path("language").asText()),
                        item.path("status").asText("").toUpperCase());
            }
            chatwootTemplates.put(owner, list);
            chatwootTemplatesRead.put(owner, System.currentTimeMillis());
        }
        return list.get(key);
    }

    // ---- sending (Chatwoot)

    /**
     * Queues one template message; the returned future ends when Chatwoot took it (or it failed). Values are
     * the template's variables in order; mapPoint "lat,lon" for the map button (null when it has none).
     */
    public CompletableFuture<WaStore.LogEntry> send(WaStore.Account account, String number, String eventKey,
            WaTemplates.Template template, List<String> values, String mapPoint) {
        String ref = UUID.randomUUID().toString();
        WaStore.LogEntry entry = new WaStore.LogEntry(ref, System.currentTimeMillis(), number, eventKey,
                template.name(), "official", "sending", null, null, null);
        store.log(account.ownerId(), entry);
        return CompletableFuture.supplyAsync(() -> {
            try {
                WaStore.LogEntry done = deliver(account, entry, number, template, values, mapPoint);
                store.log(account.ownerId(), done);
                return done;
            } catch (IOException | RuntimeException e) {
                store.log(account.ownerId(), entry.with("failed", e.getMessage()));
                throw new IllegalStateException(e.getMessage(), e);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                store.log(account.ownerId(), entry.with("failed", "stopped"));
                throw new IllegalStateException("stopped", e);
            }
        }, sender);
    }

    private WaStore.LogEntry deliver(WaStore.Account account, WaStore.LogEntry entry, String number,
            WaTemplates.Template template, List<String> values, String mapPoint)
            throws IOException, InterruptedException {
        require(account, "chatwootUrl", "chatwootAccount", "chatwootInbox", "chatwootToken");
        String language = account.language();
        String status = chatwootStatus(account, template.name(), language);
        if (!"APPROVED".equals(status)) {
            throw new IOException("Template " + template.name() + " (" + language + ") is not approved in Chatwoot yet"
                    + (status != null ? " (" + status + ")" : "") + ": Chatwoot refreshes its list every 3 hours,"
                    + " or sync it in the inbox settings");
        }
        List<String> clean = values.stream().map(WaTemplates::clean).toList();
        long conversation = conversation(account, number, clean.isEmpty() ? number : clean.get(0));

        Map<String, Object> body = new LinkedHashMap<>();
        for (int i = 0; i < clean.size(); i++) {
            body.put(String.valueOf(i + 1), clean.get(i));
        }
        Map<String, Object> processed = new LinkedHashMap<>();
        processed.put("body", body);
        if (template.mapButton()) {
            Map<String, Object> button = new LinkedHashMap<>();
            button.put("type", "url");
            // no position known at all: the map searches the vehicle's name instead of showing a wrong place
            button.put("parameter", mapPoint != null && !mapPoint.isBlank() ? mapPoint
                    : URLEncoder.encode(clean.isEmpty() ? "-" : clean.get(0), StandardCharsets.UTF_8));
            processed.put("buttons", List.of(button));
        }
        Map<String, Object> templateParams = new LinkedHashMap<>();
        templateParams.put("name", template.name());
        templateParams.put("language", language);
        templateParams.put("category", "UTILITY");
        templateParams.put("processed_params", processed);
        Map<String, Object> message = new LinkedHashMap<>();
        // what agents see in the inbox; the customer gets the template filled from processed_params
        message.put("content", WaTemplates.fill(template, language, account.brand(), clean));
        message.put("message_type", "outgoing");
        message.put("private", false);
        message.put("content_attributes", Map.of("xt_event", entry.event(), "xt_ref", entry.ref()));
        message.put("template_params", templateParams);

        String url = chatwoot(account) + "/conversations/" + conversation + "/messages";
        Answer answer;
        try {
            answer = call("POST", url, agent(account), message);
        } catch (IOException e) {
            // timed out: it may have been created; look for our reference before giving up
            Long found = findByRef(account, conversation, entry.ref());
            if (found != null) {
                return entry.sent(found, conversation);
            }
            throw e;
        }
        if (answer.status() == 404) {
            // the saved conversation is gone: find or make it again, once
            store.contact(account.ownerId(), number, null);
            conversation = conversation(account, number, clean.isEmpty() ? number : clean.get(0));
            answer = call("POST", chatwoot(account) + "/conversations/" + conversation + "/messages",
                    agent(account), message);
        }
        if (!answer.ok()) {
            throw new IOException("Chatwoot: " + answer.error());
        }
        // Chatwoot sends in the background: "queued" until its webhook says sent / delivered / read / failed
        return entry.sent(answer.body().path("id").asLong(), conversation);
    }

    private Long findByRef(WaStore.Account account, long conversation, String ref)
            throws IOException, InterruptedException {
        Answer answer = call("GET", chatwoot(account) + "/conversations/" + conversation + "/messages",
                agent(account), null);
        for (JsonNode message : answer.body().path("payload")) {
            if (ref.equals(message.path("content_attributes").path("xt_ref").asText())) {
                return message.path("id").asLong();
            }
        }
        return null;
    }

    /** the Chatwoot conversation of this number in the account's inbox: saved, found, reopened or made */
    long conversation(WaStore.Account account, String number, String name) throws IOException, InterruptedException {
        long owner = account.ownerId();
        long inbox = Long.parseLong(account.get("chatwootInbox"));
        long[] saved = store.contact(owner, number);
        if (saved != null && saved.length == 2 && saved[1] > 0) {
            return saved[1];
        }
        String base = chatwoot(account);
        long contactId = 0;
        Answer search = call("GET", base + "/contacts/search?q=" + URLEncoder.encode(number, StandardCharsets.UTF_8),
                agent(account), null);
        // the search also finds partial matches: only the same full number counts
        for (JsonNode contact : search.body().path("payload")) {
            if (number.equals(contact.path("phone_number").asText())) {
                contactId = contact.path("id").asLong();
                break;
            }
        }
        if (contactId == 0) {
            Answer created = call("POST", base + "/contacts", agent(account),
                    Map.of("inbox_id", inbox, "name", name, "phone_number", number));
            if (!created.ok()) {
                throw new IOException("Chatwoot contact: " + created.error());
            }
            contactId = created.body().path("payload").path("contact").path("id").asLong(
                    created.body().path("id").asLong());
        }
        long conversationId = 0;
        Answer conversations = call("GET", base + "/contacts/" + contactId + "/conversations", agent(account), null);
        long resolved = 0;
        for (JsonNode item : conversations.body().path("payload")) {
            if (item.path("inbox_id").asLong() != inbox) {
                continue;
            }
            if (!"resolved".equals(item.path("status").asText())) {
                conversationId = item.path("id").asLong();
                break;
            }
            resolved = item.path("id").asLong();
        }
        if (conversationId == 0 && resolved > 0) {
            call("POST", base + "/conversations/" + resolved + "/toggle_status", agent(account),
                    Map.of("status", "open"));
            conversationId = resolved;
        }
        if (conversationId == 0) {
            Answer created = call("POST", base + "/conversations", agent(account),
                    Map.of("inbox_id", inbox, "contact_id", contactId, "status", "open"));
            if (!created.ok()) {
                throw new IOException("Chatwoot conversation: " + created.error());
            }
            conversationId = created.body().path("id").asLong();
        }
        store.contact(owner, number, new long[] {contactId, conversationId});
        return conversationId;
    }

    // ---- webhook (Chatwoot)

    /** HMAC-SHA256 of "{timestamp}.{raw body}" with the webhook secret, as Chatwoot signs ("sha256=…") */
    public static boolean signatureValid(String secret, String timestamp, String signature, String body, long now) {
        if (secret == null || secret.isEmpty() || timestamp == null || signature == null) {
            return false;
        }
        try {
            long time = Long.parseLong(timestamp.trim());
            if (Math.abs(now / 1000 - time) > WEBHOOK_MAX_AGE_S) {
                return false;
            }
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] expected = ("sha256=" + HexFormat.of().formatHex(
                    mac.doFinal((timestamp.trim() + "." + body).getBytes(StandardCharsets.UTF_8))))
                    .getBytes(StandardCharsets.UTF_8);
            return MessageDigest.isEqual(expected, signature.trim().getBytes(StandardCharsets.UTF_8));
        } catch (NumberFormatException | GeneralSecurityException e) {
            return false;
        }
    }

    /**
     * One webhook call for an account; the caller already checked the signature. Only this account's inbox is
     * used: other inboxes' messages (Chatwoot sends the whole account's) are dropped without keeping anything.
     */
    public void webhook(WaStore.Account account, String body) {
        sender.execute(() -> {
            try {
                JsonNode json = mapper.readTree(body);
                long inbox = json.path("inbox").path("id").asLong(json.path("conversation").path("inbox_id").asLong());
                if (String.valueOf(inbox).equals(account.get("chatwootInbox"))
                        && "message_updated".equals(json.path("event").asText())) {
                    WaStore.LogEntry entry = store.byMessage(account.ownerId(), json.path("id").asLong());
                    if (entry != null) {
                        String status = json.path("status").asText(entry.status());
                        String error = json.path("content_attributes").path("external_error").asText(null);
                        store.log(account.ownerId(), entry.with(status, error));
                    }
                }
            } catch (IOException | RuntimeException e) {
                LOGGER.warn("WhatsApp webhook not read: {}", e.getMessage());
            }
        });
    }

    // ---- every 5 minutes: recheck messages still "queued" (a missed webhook is not sent again) and read
    // template approval while some are pending

    void housekeeping() {
        long now = System.currentTimeMillis();
        for (WaStore.Account account : store.all()) {
            if (!"official".equals(account.provider())) {
                continue;
            }
            try {
                for (WaStore.LogEntry entry : store.log(account.ownerId())) {
                    if ("queued".equals(entry.status()) && entry.messageId() != null && entry.conversationId() != null
                            && now - entry.time() > QUEUED_RECHECK_MS && now - entry.time() < 24 * 3600 * 1000L) {
                        recheck(account, entry);
                    }
                }
                boolean pending = account.templates().values().stream()
                        .anyMatch(t -> "PENDING".equals(t.status()) || "IN_APPEAL".equals(t.status()));
                long checked = account.templates().values().stream()
                        .mapToLong(WaStore.TemplateState::checked).max().orElse(0);
                if (!account.get("wabaId").isEmpty() && !account.get("metaToken").isEmpty()
                        && (pending || now - checked > 12 * 3600 * 1000L)) {
                    syncTemplates(account);
                }
            } catch (IOException | RuntimeException e) {
                LOGGER.info("WhatsApp check for account {}: {}", account.ownerId(), e.getMessage());
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return;
            }
        }
    }

    private void recheck(WaStore.Account account, WaStore.LogEntry entry) throws IOException, InterruptedException {
        Answer answer = call("GET", chatwoot(account) + "/conversations/" + entry.conversationId() + "/messages",
                agent(account), null);
        for (JsonNode message : answer.body().path("payload")) {
            if (message.path("id").asLong() == entry.messageId()) {
                String status = message.path("status").asText(entry.status());
                if (!status.equals(entry.status())) {
                    store.log(account.ownerId(), entry.with(status,
                            message.path("content_attributes").path("external_error").asText(null)));
                }
                return;
            }
        }
    }

}
