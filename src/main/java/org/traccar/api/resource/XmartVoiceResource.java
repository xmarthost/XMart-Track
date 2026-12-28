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
import org.traccar.notificators.XmartCloudVoice;
import org.traccar.notificators.XmartVoice;
import org.traccar.road.RoadFeature;
import org.traccar.road.RoadTexts;

import jakarta.annotation.security.PermitAll;
import jakarta.inject.Inject;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.NotFoundException;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.PUT;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import java.io.IOException;
import java.nio.file.Files;
import java.util.HashMap;
import java.util.Map;

/** Online Urdu voices for voice alerts (administrator settings, test, and the MP3 files phones play). */
@Path("xmart/voice")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class XmartVoiceResource extends BaseResource {

    @Inject
    private XmartCloudVoice cloudVoice;

    /** the key is never sent back, only whether one is saved */
    @GET
    @Path("cloud")
    public Map<String, Object> settings() throws Exception {
        permissionsService.checkAdmin(getUserId());
        XmartCloudVoice.Settings settings = cloudVoice.getSettings();
        Map<String, Object> result = new HashMap<>();
        result.put("provider", settings.provider());
        result.put("region", settings.region());
        result.put("voice", settings.voice());
        result.put("hasKey", settings.key() != null && !settings.key().isEmpty());
        // several keys: the next one is used when one has no credit left (only the last 4 characters are shown)
        result.put("keys", cloudVoice.keyInfo());
        // sounds already made once and kept (no AI credit used when they are spoken again)
        result.put("saved", cloudVoice.savedInfo());
        return result;
    }

    @PUT
    @Path("cloud")
    public Response save(XmartCloudVoice.Update settings) throws Exception {
        permissionsService.checkAdmin(getUserId());
        cloudVoice.setSettings(settings);
        return Response.noContent().build();
    }

    @GET
    @Path("cloud/voices")
    public Object voices() throws Exception {
        permissionsService.checkAdmin(getUserId());
        try {
            return cloudVoice.voices();
        } catch (IOException e) {
            return Response.status(Response.Status.BAD_GATEWAY).entity(Map.of("error",
                    "The voice service refused: " + e.getMessage())).build();
        }
    }

    /** fresh = delete this sentence's saved sound first, so the AI makes it again */
    public record Preview(String vehicle, String type, String voice, Boolean fresh, String style) {
    }

    /** deletes all saved sounds; the AI makes each again the next time it is spoken (uses credit again) */
    @DELETE
    @Path("cloud/saved")
    public Map<String, Object> clearSaved() throws Exception {
        permissionsService.checkAdmin(getUserId());
        return Map.of("deleted", cloudVoice.clearSaved());
    }

    /** a test sentence in the chosen online voice; returns the link of the MP3 */
    @POST
    @Path("cloud/preview")
    public Map<String, Object> preview(Preview preview) throws Exception {
        permissionsService.checkAdmin(getUserId());
        String vehicle = preview.vehicle() != null && !preview.vehicle().isBlank() ? preview.vehicle() : "LEA-4521";
        // road alert features (camera, motorway, rush...) and the classic voice alert types
        var road = RoadFeature.of(preview.type() != null ? preview.type() : "");
        boolean brief = XmartVoice.SHORT.equals(preview.style());
        String text = road.isPresent() ? XmartVoice.pick(RoadTexts.sample(road.get(), vehicle), "ur", brief)
                : XmartVoice.sample(preview.type(), vehicle, brief);
        if (!cloudVoice.enabled() && (preview.voice() == null || preview.voice().isBlank())) {
            return Map.of("ok", false, "text", text, "error", "Online voice is off: the phone voice speaks.");
        }
        if (Boolean.TRUE.equals(preview.fresh())) {
            cloudVoice.forget(text, preview.voice());
        }
        String name = cloudVoice.synthesize(text, preview.voice());
        if (name == null) {
            String reason = cloudVoice.lastError();
            return Map.of("ok", false, "text", text, "error", "No sound from the online voice service"
                    + (reason != null ? ": " + reason : ". Check the key, the voice and the account credit."));
        }
        return Map.of("ok", true, "text", text, "url", "api/xmart/voice/audio/" + name);
    }

    /** the MP3 for a voice alert; the name is a long random-looking hash, so it needs no login */
    @PermitAll
    @GET
    @Path("audio/{name}")
    @Produces({"audio/mpeg", "audio/wav"})
    public Response audio(@PathParam("name") String name) {
        // <hash>.wav: the iPhone copy (notification sound), made from the MP3 when first asked
        boolean wav = name != null && name.endsWith(".wav");
        var file = wav ? cloudVoice.wav(name.substring(0, name.length() - 4)) : cloudVoice.file(name);
        if (file == null || !Files.exists(file)) {
            throw new NotFoundException();
        }
        return Response.ok(file.toFile(), wav ? "audio/wav" : "audio/mpeg")
                .header("Cache-Control", "max-age=86400").build();
    }

}
