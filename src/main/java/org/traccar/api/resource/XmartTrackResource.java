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
import org.traccar.helper.model.PositionUtil;
import org.traccar.model.Device;
import org.traccar.model.Position;
import org.traccar.model.UserRestrictions;
import org.traccar.storage.StorageException;

import jakarta.ws.rs.GET;
import jakarta.ws.rs.HeaderParam;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.WebApplicationException;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Date;
import java.util.Locale;
import java.util.zip.GZIPOutputStream;

/**
 * Playback track for the app: only what the map and the player need, one small array per point
 * {@code [fixTime ms, latitude, longitude, speed knots, course, flags]} (flags: 1 valid, 2 motion,
 * 4 ignition known, 8 ignition on), gzip-compressed. A day of points is a few dozen KB instead of the
 * several MB of the full route report, so it loads in a second or two on a phone.
 */
@Path("xmart/track")
public class XmartTrackResource extends BaseResource {

    private static final long MAX_PERIOD_MS = 8L * 24 * 3600 * 1000;

    static int flags(Position position) {
        int flags = position.getValid() ? 1 : 0;
        if (position.getBoolean(Position.KEY_MOTION)) {
            flags |= 2;
        }
        if (position.hasAttribute(Position.KEY_IGNITION)) {
            flags |= 4;
            if (position.getBoolean(Position.KEY_IGNITION)) {
                flags |= 8;
            }
        }
        return flags;
    }

    static void append(StringBuilder json, Position position) {
        json.append('[').append(position.getFixTime().getTime())
                .append(',').append(String.format(Locale.ROOT, "%.6f", position.getLatitude()))
                .append(',').append(String.format(Locale.ROOT, "%.6f", position.getLongitude()))
                .append(',').append(String.format(Locale.ROOT, "%.1f", position.getSpeed()))
                .append(',').append(Math.round(position.getCourse()))
                .append(',').append(flags(position)).append(']');
    }

    @GET
    @Produces(MediaType.APPLICATION_JSON)
    public Response get(
            @QueryParam("deviceId") long deviceId, @QueryParam("from") Date from, @QueryParam("to") Date to,
            @HeaderParam("Accept-Encoding") String encoding) throws StorageException, IOException {
        permissionsService.checkRestriction(getUserId(), UserRestrictions::getDisableReports);
        permissionsService.checkPermission(Device.class, getUserId(), deviceId);
        if (from == null || to == null || !to.after(from) || to.getTime() - from.getTime() > MAX_PERIOD_MS) {
            throw new WebApplicationException(Response.status(Response.Status.BAD_REQUEST)
                    .entity("from / to: up to 8 days").type(MediaType.TEXT_PLAIN).build());
        }
        StringBuilder json = new StringBuilder("[");
        try (var positions = PositionUtil.getPositionsStream(storage, deviceId, from, to, 0, 0)) {
            boolean first = true;
            for (var iterator = positions.iterator(); iterator.hasNext();) {
                Position position = iterator.next();
                if (position.getFixTime() == null) {
                    continue;
                }
                if (!first) {
                    json.append(',');
                }
                append(json, position);
                first = false;
            }
        }
        byte[] body = json.append(']').toString().getBytes(StandardCharsets.UTF_8);
        if (encoding != null && encoding.contains("gzip")) {
            ByteArrayOutputStream out = new ByteArrayOutputStream(body.length / 4 + 64);
            try (GZIPOutputStream gzip = new GZIPOutputStream(out)) {
                gzip.write(body);
            }
            return Response.ok(out.toByteArray()).header("Content-Encoding", "gzip")
                    .header("Vary", "Accept-Encoding").build();
        }
        return Response.ok(body).build();
    }

}
