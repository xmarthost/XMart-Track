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
package org.traccar.api.resource;

import org.traccar.api.BaseResource;
import org.traccar.model.ObjectOperation;
import org.traccar.model.Server;
import org.traccar.notificators.XmartMessages;
import org.traccar.session.cache.CacheManager;
import org.traccar.sms.XmartSmsPush;
import org.traccar.sms.XmartSmsQueue;
import org.traccar.storage.StorageException;
import org.traccar.storage.query.Columns;
import org.traccar.storage.query.Condition;
import org.traccar.storage.query.Request;

import jakarta.annotation.security.PermitAll;
import jakarta.inject.Inject;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.HeaderParam;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.WebApplicationException;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * Endpoints for the XMart SMS app: it signs in with the gateway token from the web panel
 * (Settings, Integrations, SMS gateway, provider "XMart SMS app"), takes the waiting messages,
 * sends them from the phone's SIM and reports the result. Administrators read the history.
 */
@Path("xmart/sms-gateway")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class XmartSmsGatewayResource extends BaseResource {

    public static final String KEY_APP_TOKEN = "xm.sms.appToken";
    private static final long MAX_WAIT_MS = 25_000;

    @Inject
    private CacheManager cacheManager;

    public record Report(long id, String status, String error) {
    }

    private void checkToken(String header, String query) {
        Server server = cacheManager.getServer();
        String expected = server != null ? server.getString(KEY_APP_TOKEN) : null;
        String given = header != null && !header.isBlank() ? header.trim() : query;
        if (given != null && given.startsWith("Bearer ")) {
            given = given.substring(7).trim();
        }
        if (expected == null || expected.isBlank() || given == null || !MessageDigest.isEqual(
                expected.getBytes(StandardCharsets.UTF_8), given.getBytes(StandardCharsets.UTF_8))) {
            throw new WebApplicationException(Response.status(Response.Status.UNAUTHORIZED)
                    .entity("Wrong gateway token").type(MediaType.TEXT_PLAIN).build());
        }
    }

    @PermitAll
    @GET
    @Path("pending")
    public List<XmartSmsQueue.Message> pending(
            @HeaderParam("Authorization") String authorization, @QueryParam("token") String token,
            @QueryParam("wait") int wait) throws InterruptedException {
        checkToken(authorization, token);
        long waitMs = Math.min(MAX_WAIT_MS, Math.max(0, wait) * 1000L);
        return XmartSmsQueue.take(waitMs, 10);
    }

    @PermitAll
    @POST
    @Path("status")
    public Response status(
            @HeaderParam("Authorization") String authorization, @QueryParam("token") String token,
            List<Report> reports) {
        checkToken(authorization, token);
        if (reports != null) {
            for (Report report : reports) {
                XmartSmsQueue.report(report.id(), report.status(), report.error());
            }
        }
        return Response.noContent().build();
    }

    public record MessageText(String type, String label, String sms, String wa, String smsCustom, String waCustom) {
    }

    /** the alert texts customers get: defaults and the administrator's own texts (server attributes) */
    public record Registration(String token) {
    }

    /** the XMart SMS app's Firebase token: SMS are then pushed to it at once (newest 3 phones kept) */
    @PermitAll
    @POST
    @Path("register")
    public Map<String, Object> register(
            @HeaderParam("Authorization") String authorization, @QueryParam("token") String token,
            Registration registration) throws Exception {
        checkToken(authorization, token);
        if (registration == null || registration.token() == null || registration.token().isBlank()) {
            throw new WebApplicationException(Response.status(Response.Status.BAD_REQUEST).build());
        }
        Server server = storage.getObject(Server.class, new Request(new Columns.All()));
        List<String> tokens = new ArrayList<>();
        tokens.add(registration.token().trim());
        XmartSmsPush.tokens(server).stream().filter(t -> !tokens.contains(t)).limit(2).forEach(tokens::add);
        String value = String.join(",", tokens);
        if (!value.equals(server.getString(XmartSmsPush.KEY_TOKENS))) {
            server.set(XmartSmsPush.KEY_TOKENS, value);
            storage.updateObject(server, new Request(
                    new Columns.Include("attributes"), new Condition.Equals("id", server.getId())));
            cacheManager.invalidateObject(true, Server.class, server.getId(), ObjectOperation.UPDATE);
        }
        return Map.of("push", XmartSmsPush.available());
    }

    @GET
    @Path("messages")
    public Map<String, Object> messages() throws StorageException {
        permissionsService.checkAdmin(getUserId());
        Server server = cacheManager.getServer();
        List<MessageText> list = XmartMessages.TYPES.stream().map(type -> new MessageText(
                type.type(), type.label(),
                XmartMessages.defaultText(XmartMessages.SMS, type.type()),
                XmartMessages.defaultText(XmartMessages.WHATSAPP, type.type()),
                server.getString(XmartMessages.key(XmartMessages.SMS, type.type())),
                server.getString(XmartMessages.key(XmartMessages.WHATSAPP, type.type())))).toList();
        return Map.of("placeholders", XmartMessages.PLACEHOLDERS, "types", list);
    }

    @GET
    @Path("history")
    public Map<String, Object> history(@QueryParam("limit") int limit) throws StorageException {
        permissionsService.checkAdmin(getUserId());
        return Map.of(
                "lastContact", XmartSmsQueue.lastContact(),
                "messages", XmartSmsQueue.history(limit > 0 ? Math.min(limit, 500) : 200));
    }

}
