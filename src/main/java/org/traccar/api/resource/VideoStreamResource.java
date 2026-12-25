/*
 * Copyright 2026 Anton Tananaev (anton@traccar.org)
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

import io.netty.buffer.ByteBuf;
import org.glassfish.jersey.server.CloseableService;
import org.traccar.api.BaseResource;
import org.traccar.database.CommandsManager;
import org.traccar.database.MediaManager;
import org.traccar.media.RecordingCloud;
import org.traccar.media.RemoteStorage;
import org.traccar.media.VideoStreamManager;
import org.traccar.model.Command;
import org.traccar.model.Device;
import org.traccar.storage.StorageException;
import org.traccar.storage.query.Columns;
import org.traccar.storage.query.Condition;
import org.traccar.storage.query.Request;

import jakarta.inject.Inject;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.HeaderParam;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.PUT;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.WebApplicationException;
import jakarta.ws.rs.core.Context;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.core.StreamingOutput;
import java.io.IOException;
import java.io.InputStream;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Path("stream")
public class VideoStreamResource extends BaseResource {

    @Inject
    private VideoStreamManager streamManager;

    @Inject
    private CommandsManager commandsManager;

    @Inject
    private MediaManager mediaManager;

    @Inject
    private RecordingCloud recordingCloud;

    @Context
    private CloseableService closeableService;

    private void send(long deviceId, String type, int channel, Map<String, Object> attributes) throws Exception {
        permissionsService.checkPermission(Device.class, getUserId(), deviceId);
        Command command = new Command();
        command.setDeviceId(deviceId);
        command.setType(type);
        command.set(Command.KEY_INDEX, channel);
        command.set(Command.KEY_NO_QUEUE, true); // video is only useful now, never later
        command.getAttributes().putAll(attributes);
        commandsManager.sendCommand(command);
    }

    private static void put(Map<String, Object> map, String key, Object value) {
        if (value != null) {
            map.put(key, value);
        }
    }

    // live video (from/to empty) or a recording (from/to = ISO times); stream 0 = HD, 1 = smooth
    @POST
    @Path("{deviceId}/{channel}/start")
    @Produces(MediaType.APPLICATION_JSON)
    public Response start(
            @PathParam("deviceId") long deviceId,
            @PathParam("channel") int channel,
            @QueryParam("stream") int stream,
            @QueryParam("from") String from,
            @QueryParam("to") String to) throws Exception {

        boolean playback = from != null && !from.isEmpty();
        Map<String, Object> attributes = new HashMap<>();
        attributes.put("stream", playback ? (stream == 1 ? 2 : 0) : stream);
        attributes.put("audio", true); // picture and sound; the app starts muted
        if (playback) {
            put(attributes, "from", from);
            put(attributes, "to", to);
        }
        streamManager.removeStream(deviceId, channel);
        streamManager.touch(deviceId, channel);
        if (playback && recordingCloud.autoSave()) {
            // the playback is also saved to the recording storage (uploaded when it ends)
            Device device = storage.getObject(Device.class, new Request(
                    new Columns.All(), new Condition.Equals("id", deviceId)));
            String name = "playback-" + channel + "-" + from.replaceAll("\\D", "").substring(0, Math.min(14,
                    from.replaceAll("\\D", "").length()));
            streamManager.recordOnStart(deviceId, channel, () -> {
                try {
                    var file = mediaManager.getFilePath(device.getUniqueId(), name + ".ts");
                    return recordingCloud.wrap(
                            mediaManager.createFileStream(device.getUniqueId(), name, "ts"), file,
                            device.getUniqueId());
                } catch (IOException e) {
                    return null;
                }
            });
        }
        send(deviceId, playback ? Command.TYPE_VIDEO_PLAYBACK : Command.TYPE_VIDEO_START, channel, attributes);
        if (!playback) {
            streamManager.checkChannel(deviceId, channel);
        }
        return Response.ok(Map.of("playlist", "api/stream/" + deviceId + "/" + channel + "/live.m3u8")).build();
    }

    // cameras found to be not plugged in (no picture while the vehicle's other cameras work)
    @GET
    @Path("{deviceId}/channels")
    @Produces(MediaType.APPLICATION_JSON)
    public Map<String, Object> channels(@PathParam("deviceId") long deviceId) throws StorageException {
        permissionsService.checkPermission(Device.class, getUserId(), deviceId);
        return Map.of("missing", streamManager.getMissingChannels(deviceId));
    }

    // "show all cameras": try every channel again
    @POST
    @Path("{deviceId}/channels/reset")
    public Response resetChannels(@PathParam("deviceId") long deviceId) throws StorageException {
        permissionsService.checkPermission(Device.class, getUserId(), deviceId);
        streamManager.clearMissingChannels(deviceId);
        return Response.noContent().build();
    }

    @POST
    @Path("{deviceId}/{channel}/stop")
    public Response stop(
            @PathParam("deviceId") long deviceId,
            @PathParam("channel") int channel,
            @QueryParam("playback") boolean playback) throws Exception {

        streamManager.release(deviceId, channel);
        if (playback) {
            streamManager.stopRecording(deviceId, channel); // a saved playback goes to the storage now
        }
        try {
            send(deviceId, playback ? Command.TYPE_VIDEO_PLAYBACK_STOP : Command.TYPE_VIDEO_STOP, channel, Map.of());
        } catch (RuntimeException e) {
            // tracker offline: the video link closes by itself
        }
        return Response.noContent().build();
    }

    // record what the camera shows into a video file; stop gives the file (api/media/{uniqueId}/{file})
    @POST
    @Path("{deviceId}/{channel}/record")
    @Produces(MediaType.APPLICATION_JSON)
    public Response record(
            @PathParam("deviceId") long deviceId,
            @PathParam("channel") int channel,
            @QueryParam("stop") boolean stop) throws Exception {

        permissionsService.checkPermission(Device.class, getUserId(), deviceId);
        if (stop) {
            streamManager.stopRecording(deviceId, channel);
            return Response.noContent().build();
        }
        Device device = storage.getObject(Device.class, new Request(
                new Columns.All(), new Condition.Equals("id", deviceId)));
        String name = "video-" + channel + "-"
                + new SimpleDateFormat("yyyyMMddHHmmss").format(new Date());
        var output = mediaManager.createFileStream(device.getUniqueId(), name, "ts");
        if (recordingCloud.enabled()) {
            output = recordingCloud.wrap(
                    output, mediaManager.getFilePath(device.getUniqueId(), name + ".ts"), device.getUniqueId());
        }
        if (!streamManager.startRecording(deviceId, channel, output)) {
            output.close();
            return Response.status(Response.Status.CONFLICT).build();
        }
        return Response.ok(Map.of("file", "api/media/" + device.getUniqueId() + "/" + name + ".ts")).build();
    }

    // saved photos and video clips of the vehicle (newest first)
    @GET
    @Path("{deviceId}/files")
    @Produces(MediaType.APPLICATION_JSON)
    public List<Map<String, String>> files(@PathParam("deviceId") long deviceId) throws StorageException {
        permissionsService.checkPermission(Device.class, getUserId(), deviceId);
        Device device = storage.getObject(Device.class, new Request(
                new Columns.All(), new Condition.Equals("id", deviceId)));
        List<Map<String, String>> result = new ArrayList<>();
        // saved on the recording storage (Storage Box / cPanel)
        for (RecordingCloud.Clip clip : recordingCloud.list(device.getUniqueId())) {
            result.add(Map.of(
                    "name", clip.name(),
                    "type", "video",
                    "storage", "cloud",
                    "size", String.valueOf(clip.size()),
                    "url", "api/stream/" + deviceId + "/saved/" + clip.name()));
        }
        mediaManager.listFiles(device.getUniqueId()).stream()
                .map(name -> Map.of(
                        "name", name,
                        "type", name.endsWith(".jpg") ? "photo" : "video",
                        "url", "api/media/" + device.getUniqueId() + "/" + name))
                .forEach(result::add);
        return result;
    }

    private RecordingCloud.Clip clip(long deviceId, String name) throws StorageException {
        permissionsService.checkPermission(Device.class, getUserId(), deviceId);
        Device device = storage.getObject(Device.class, new Request(
                new Columns.All(), new Condition.Equals("id", deviceId)));
        RecordingCloud.Clip clip = device != null ? recordingCloud.find(device.getUniqueId(), name) : null;
        if (clip == null) {
            throw new WebApplicationException(Response.Status.NOT_FOUND);
        }
        return clip;
    }

    // a saved recording, read from the storage while it plays (seeking works: Range requests)
    @GET
    @Path("{deviceId}/saved/{name}")
    public Response saved(
            @PathParam("deviceId") long deviceId,
            @PathParam("name") String name,
            @HeaderParam("Range") String range) throws Exception {

        RecordingCloud.Clip clip = clip(deviceId, name);
        long start = 0;
        Long end = null;
        if (range != null && range.startsWith("bytes=")) {
            String[] parts = range.substring(6).split(",")[0].split("-", -1);
            if (!parts[0].isEmpty()) {
                start = Long.parseLong(parts[0].trim());
            }
            if (parts.length > 1 && !parts[1].isEmpty()) {
                end = Long.parseLong(parts[1].trim());
            }
        }
        RemoteStorage.Download download = recordingCloud.open(clip, start);
        long length = download.length();
        long last = end != null ? Math.min(end, length - 1) : length - 1;
        long count = Math.max(0, last - start + 1);
        InputStream input = download.stream();
        closeableService.add(input);
        StreamingOutput body = output -> {
            byte[] buffer = new byte[64 * 1024];
            long left = count;
            while (left > 0) {
                int read = input.read(buffer, 0, (int) Math.min(buffer.length, left));
                if (read < 0) {
                    break;
                }
                output.write(buffer, 0, read);
                left -= read;
            }
        };
        String type = name.endsWith(".mp4") ? "video/mp4" : "video/mp2t";
        Response.ResponseBuilder response = range != null
                ? Response.status(206).header("Content-Range", "bytes " + start + "-" + last + "/" + length)
                : Response.ok();
        return response.entity(body).type(type)
                .header("Accept-Ranges", "bytes")
                .header("Content-Length", count)
                .build();
    }

    @DELETE
    @Path("{deviceId}/saved/{name}")
    public Response deleteSaved(
            @PathParam("deviceId") long deviceId, @PathParam("name") String name) throws Exception {
        permissionsService.checkManager(getUserId());
        recordingCloud.delete(clip(deviceId, name));
        return Response.noContent().build();
    }

    /** recording storage settings (administrator); the password is never sent back */
    @GET
    @Path("storage")
    @Produces(MediaType.APPLICATION_JSON)
    public Map<String, Object> storageSettings() throws StorageException {
        permissionsService.checkAdmin(getUserId());
        RemoteStorage.Settings settings = recordingCloud.getSettings();
        Map<String, Object> result = new HashMap<>();
        result.put("type", settings.type());
        result.put("host", settings.host());
        result.put("port", settings.port());
        result.put("username", settings.username());
        result.put("hasPassword", settings.password() != null && !settings.password().isEmpty());
        result.put("folder", settings.folder());
        result.put("retentionDays", settings.retentionDays());
        result.put("autoSave", settings.autoSave());
        return result;
    }

    @PUT
    @Path("storage")
    @Consumes(MediaType.APPLICATION_JSON)
    public Response saveStorageSettings(RemoteStorage.Settings settings) throws Exception {
        permissionsService.checkAdmin(getUserId());
        recordingCloud.setSettings(settings);
        return Response.noContent().build();
    }

    @POST
    @Path("storage/test")
    @Consumes(MediaType.APPLICATION_JSON)
    @Produces(MediaType.APPLICATION_JSON)
    public Map<String, Object> testStorage(RemoteStorage.Settings settings) throws Exception {
        permissionsService.checkAdmin(getUserId());
        long started = System.currentTimeMillis();
        try {
            recordingCloud.test(settings);
            return Map.of("ok", true, "ms", System.currentTimeMillis() - started);
        } catch (IOException e) {
            return Map.of("ok", false, "error", String.valueOf(e.getMessage()));
        }
    }

    // camera photo, it arrives as a position with an image a few seconds later
    @POST
    @Path("{deviceId}/{channel}/photo")
    public Response photo(
            @PathParam("deviceId") long deviceId,
            @PathParam("channel") int channel) throws Exception {

        send(deviceId, Command.TYPE_REQUEST_PHOTO, channel, Map.of());
        return Response.noContent().build();
    }

    // asks the camera which recordings it has between from and to (ISO times); read them with GET
    @POST
    @Path("{deviceId}/recordings")
    public Response findRecordings(
            @PathParam("deviceId") long deviceId,
            @QueryParam("channel") int channel,
            @QueryParam("from") String from,
            @QueryParam("to") String to) throws Exception {

        permissionsService.checkPermission(Device.class, getUserId(), deviceId);
        streamManager.clearRecordings(deviceId);
        Map<String, Object> attributes = new HashMap<>();
        put(attributes, "from", from);
        put(attributes, "to", to);
        send(deviceId, Command.TYPE_VIDEO_LIST, channel, attributes);
        return Response.noContent().build();
    }

    @GET
    @Path("{deviceId}/recordings")
    @Produces(MediaType.APPLICATION_JSON)
    public Response recordings(@PathParam("deviceId") long deviceId) throws StorageException {
        permissionsService.checkPermission(Device.class, getUserId(), deviceId);
        List<Map<String, Object>> files = streamManager.getRecordings(deviceId);
        return files != null ? Response.ok(files).build() : Response.noContent().build();
    }

    @GET
    @Path("{deviceId}/{channel}/live.m3u8")
    public Response playlist(
            @PathParam("deviceId") long deviceId,
            @PathParam("channel") int channel,
            @QueryParam("token") String token) throws StorageException {

        permissionsService.checkPermission(Device.class, getUserId(), deviceId);
        streamManager.touch(deviceId, channel);
        String playlist = streamManager.getPlaylist(deviceId, channel);
        if (token != null && !token.isEmpty()) {
            // the pieces need the same login as the list (app video players send no login header)
            String query = ".ts?token=" + URLEncoder.encode(token, StandardCharsets.UTF_8) + "\n";
            playlist = playlist.replace(".ts\n", query);
        }
        return Response.ok(playlist, "application/vnd.apple.mpegurl").build();
    }

    @GET
    @Path("{deviceId}/{channel}/{index}.ts")
    public Response segment(
            @PathParam("deviceId") long deviceId,
            @PathParam("channel") int channel,
            @PathParam("index") int index) throws StorageException {

        permissionsService.checkPermission(Device.class, getUserId(), deviceId);
        streamManager.touch(deviceId, channel);
        ByteBuf data = streamManager.getSegment(deviceId, channel, index);
        if (data == null) {
            return Response.status(Response.Status.NOT_FOUND).build();
        }
        closeableService.add(data::release);
        StreamingOutput stream = output -> data.getBytes(data.readerIndex(), output, data.readableBytes());
        return Response.ok(stream, "video/mp2t").build();
    }

}
