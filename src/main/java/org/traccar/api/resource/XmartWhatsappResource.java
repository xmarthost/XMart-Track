/*
 * Copyright 2026 XMart Track
 *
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
package org.traccar.api.resource;

import org.traccar.api.BaseResource;
import org.traccar.api.security.XmartHierarchy;
import org.traccar.model.User;
import org.traccar.storage.query.Columns;
import org.traccar.storage.query.Condition;
import org.traccar.storage.query.Request;
import org.traccar.whatsapp.WaOfficial;
import org.traccar.whatsapp.WaStore;
import org.traccar.whatsapp.WaTemplates;

import jakarta.annotation.security.PermitAll;
import jakarta.inject.Inject;
import jakarta.ws.rs.BadRequestException;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.HeaderParam;
import jakarta.ws.rs.NotFoundException;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.PUT;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import java.io.IOException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;

/**
 * Settings -> WhatsApp (administrator only): one setup for the main account (0) and one for each dealer
 * connected, the official templates, tests and the send log; plus the Chatwoot webhook of each setup.
 */
@Path("xmart/whatsapp")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class XmartWhatsappResource extends BaseResource {

    public record Update(Map<String, String> settings, Map<String, Boolean> events, List<String> clear) {
    }

    public record TestSend(String number) {
    }

    @Inject
    private WaStore store;

    @Inject
    private WaOfficial official;

    /** Main and every dealer, with the setup each has (provider), so the page can list them */
    @GET
    @Path("accounts")
    public List<Map<String, Object>> accounts() throws Exception {
        permissionsService.checkAdmin(getUserId());
        List<Map<String, Object>> result = new ArrayList<>();
        result.add(row(0, "Main account (XMart Track)", true));
        List<User> users = storage.getObjects(User.class, new Request(new Columns.All()));
        for (User user : users) {
            if (!user.getAdministrator() && XmartHierarchy.isDealer(user)) {
                result.add(row(user.getId(), user.getName(), true));
            }
        }
        return result;
    }

    private Map<String, Object> row(long ownerId, String name, boolean dealer) {
        WaStore.Account account = store.get(ownerId);
        Map<String, Object> row = new LinkedHashMap<>();
        row.put("ownerId", ownerId);
        row.put("name", name);
        row.put("dealer", dealer && ownerId != 0);
        row.put("configured", account != null);
        row.put("provider", account != null ? account.provider() : ownerId == 0 ? "sender" : null);
        return row;
    }

    private WaStore.Account existing(long ownerId) {
        WaStore.Account account = store.get(ownerId);
        if (account == null && ownerId == 0) {
            return store.main();
        }
        if (account == null) {
            throw new NotFoundException();
        }
        return account;
    }

    /** a setup as the page shows it: secrets only as "saved" (never their value) */
    @GET
    @Path("account/{ownerId}")
    public Map<String, Object> account(@PathParam("ownerId") long ownerId) throws Exception {
        permissionsService.checkAdmin(getUserId());
        WaStore.Account account = store.get(ownerId);
        if (account == null) {
            account = new WaStore.Account(ownerId, Map.of(), Map.of(), Map.of());
        }
        Map<String, Object> settings = new LinkedHashMap<>();
        List<String> saved = new ArrayList<>();
        for (String field : WaStore.FIELDS) {
            String value = account.get(field);
            if (WaStore.SECRETS.contains(field)) {
                if (!value.isEmpty()) {
                    saved.add(field);
                }
            } else {
                settings.put(field, value);
            }
        }
        settings.put("provider", account.provider());
        settings.put("language", account.language());
        Map<String, Boolean> events = new LinkedHashMap<>();
        List<Map<String, Object>> templates = new ArrayList<>();
        for (WaTemplates.Template template : WaTemplates.ALL) {
            if (!WaTemplates.CONNECTED.equals(template.key())) {
                events.put(template.key(), account.eventOn(template.key()));
            }
            WaStore.TemplateState state = account.templates().get(
                    WaOfficial.templateKey(template.name(), account.language()));
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("key", template.key());
            item.put("name", template.name());
            item.put("label", template.label());
            item.put("language", account.language());
            item.put("text", template.body(account.language(), account.brand()));
            item.put("status", state != null ? state.status() : "NOT_SUBMITTED");
            item.put("reason", state != null ? state.reason() : "");
            item.put("checked", state != null ? state.checked() : 0);
            templates.add(item);
        }
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("ownerId", ownerId);
        result.put("configured", store.get(ownerId) != null);
        result.put("settings", settings);
        result.put("saved", saved);
        result.put("events", events);
        result.put("templates", templates);
        result.put("webhookPath", "/api/xmart/whatsapp/webhook/" + ownerId);
        return result;
    }

    @PUT
    @Path("account/{ownerId}")
    public Response save(@PathParam("ownerId") long ownerId, Update update) throws Exception {
        permissionsService.checkAdmin(getUserId());
        if (ownerId != 0) {
            User user = storage.getObject(User.class, new Request(
                    new Columns.All(), new Condition.Equals("id", ownerId)));
            if (user == null || !XmartHierarchy.isDealer(user)) {
                throw new BadRequestException("Only a dealer can have their own WhatsApp");
            }
        }
        WaStore.Account current = store.get(ownerId);
        Map<String, String> settings = new HashMap<>(current != null ? current.settings() : Map.of());
        if (update.settings() != null) {
            update.settings().forEach((key, value) -> {
                if (!WaStore.FIELDS.contains(key) || value == null) {
                    return;
                }
                String text = value.trim();
                // a secret is only replaced when a new one is typed
                if (WaStore.SECRETS.contains(key) && text.isEmpty()) {
                    return;
                }
                settings.put(key, text);
            });
        }
        if (update.clear() != null) {
            update.clear().stream().filter(WaStore.SECRETS::contains).forEach(settings::remove);
        }
        String provider = settings.getOrDefault("provider", ownerId == 0 ? "sender" : "off");
        if (!List.of("sender", "official", "off").contains(provider)) {
            throw new BadRequestException("Unknown provider");
        }
        for (String number : List.of("chatwootAccount", "chatwootInbox", "minGap", "countryCode")) {
            String value = settings.getOrDefault(number, "");
            if (!value.isEmpty() && !value.matches("\\d{1,12}")) {
                throw new BadRequestException(number + " must be a number");
            }
        }
        String url = settings.getOrDefault("chatwootUrl", "");
        if (!url.isEmpty() && !url.matches("https?://[^\\s/]+(/[^\\s]*)?")) {
            throw new BadRequestException("Chatwoot address must start with https://");
        }
        Map<String, Boolean> events = new HashMap<>(current != null ? current.events() : Map.of());
        if (update.events() != null) {
            update.events().forEach((key, on) -> {
                if (WaTemplates.forEvent(key) != null && on != null) {
                    events.put(key, on);
                }
            });
        }
        store.save(new WaStore.Account(ownerId, settings, events,
                current != null ? current.templates() : Map.of()));
        return Response.noContent().build();
    }

    /** removes a dealer's setup: their customers follow the main account's rules again */
    @DELETE
    @Path("account/{ownerId}")
    public Response remove(@PathParam("ownerId") long ownerId) throws Exception {
        permissionsService.checkAdmin(getUserId());
        store.delete(ownerId);
        return Response.noContent().build();
    }

    private static Map<String, Object> message(boolean ok, String text) {
        return Map.of("ok", ok, "message", text != null ? text : "");
    }

    @POST
    @Path("account/{ownerId}/test-chatwoot")
    public Map<String, Object> testChatwoot(@PathParam("ownerId") long ownerId) throws Exception {
        permissionsService.checkAdmin(getUserId());
        try {
            return message(true, official.testChatwoot(existing(ownerId)));
        } catch (IOException e) {
            return message(false, e.getMessage());
        }
    }

    @POST
    @Path("account/{ownerId}/test-meta")
    public Map<String, Object> testMeta(@PathParam("ownerId") long ownerId) throws Exception {
        permissionsService.checkAdmin(getUserId());
        try {
            return message(true, official.testMeta(existing(ownerId)));
        } catch (IOException e) {
            return message(false, e.getMessage());
        }
    }

    /** sends the templates Meta does not have yet for approval */
    @POST
    @Path("account/{ownerId}/templates/submit")
    public Object submit(@PathParam("ownerId") long ownerId) throws Exception {
        permissionsService.checkAdmin(getUserId());
        try {
            return Map.of("ok", true, "results", official.submitMissing(existing(ownerId)));
        } catch (IOException e) {
            return message(false, e.getMessage());
        }
    }

    /** reads the templates' approval from Meta */
    @POST
    @Path("account/{ownerId}/templates/sync")
    public Map<String, Object> sync(@PathParam("ownerId") long ownerId) throws Exception {
        permissionsService.checkAdmin(getUserId());
        try {
            return message(true, official.syncTemplates(existing(ownerId)).size() + " templates read from Meta");
        } catch (IOException e) {
            return message(false, e.getMessage());
        }
    }

    /** the "alerts connected" template to one number, through this setup's official WhatsApp */
    @POST
    @Path("account/{ownerId}/send-test")
    public Map<String, Object> sendTest(@PathParam("ownerId") long ownerId, TestSend test) throws Exception {
        permissionsService.checkAdmin(getUserId());
        WaStore.Account account = existing(ownerId);
        String digits = test != null && test.number() != null ? test.number().replaceAll("[^0-9]", "") : "";
        if (digits.length() < 9) {
            return message(false, "Type the number with country code, e.g. 923001234567");
        }
        String number = "+" + (digits.startsWith("0") ? account.get("countryCode", "92") + digits.substring(1)
                : digits);
        try {
            WaStore.LogEntry entry = official.send(account, number, WaTemplates.CONNECTED,
                    WaTemplates.forEvent(WaTemplates.CONNECTED), List.of("TEST-123"), null)
                    .get(90, TimeUnit.SECONDS);
            return message(true, "Chatwoot took the message (" + entry.status()
                    + "). The log shows when WhatsApp delivers it.");
        } catch (ExecutionException e) {
            return message(false, e.getCause() != null ? e.getCause().getMessage() : e.getMessage());
        }
    }

    @GET
    @Path("account/{ownerId}/log")
    public List<WaStore.LogEntry> log(@PathParam("ownerId") long ownerId) throws Exception {
        permissionsService.checkAdmin(getUserId());
        return store.log(ownerId);
    }

    /**
     * Chatwoot's webhook. Answered at once; only a correct signature counts, and only the setup's own inbox
     * is used (everything else is dropped without being kept or logged).
     */
    @PermitAll
    @POST
    @Path("webhook/{ownerId}")
    @Consumes(MediaType.WILDCARD)
    public Response webhook(
            @PathParam("ownerId") long ownerId,
            @HeaderParam("X-Chatwoot-Signature") String signature,
            @HeaderParam("X-Chatwoot-Timestamp") String timestamp,
            String body) {
        WaStore.Account account = store.get(ownerId);
        if (account == null || !WaOfficial.signatureValid(account.get("webhookSecret"), timestamp, signature,
                body != null ? body : "", System.currentTimeMillis())) {
            return Response.status(Response.Status.UNAUTHORIZED).build();
        }
        official.webhook(account, body);
        return Response.ok().build();
    }

}
