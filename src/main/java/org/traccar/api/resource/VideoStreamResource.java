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
import org.traccar.media.VideoStreamManager;
import org.traccar.model.Command;
import org.traccar.model.Device;
import org.traccar.storage.StorageException;
import org.traccar.storage.query.Columns;
import org.traccar.storage.query.Condition;
import org.traccar.storage.query.Request;

import jakarta.inject.Inject;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.Context;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.core.StreamingOutput;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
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
        return mediaManager.listFiles(device.getUniqueId()).stream()
                .map(name -> Map.of(
                        "name", name,
                        "type", name.endsWith(".jpg") ? "photo" : "video",
                        "url", "api/media/" + device.getUniqueId() + "/" + name))
                .toList();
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
