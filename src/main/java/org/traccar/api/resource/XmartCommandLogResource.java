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
import org.traccar.model.Device;
import org.traccar.model.XmartCommandLog;
import org.traccar.storage.StorageException;
import org.traccar.storage.query.Columns;
import org.traccar.storage.query.Condition;
import org.traccar.storage.query.Order;
import org.traccar.storage.query.Request;

import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.MediaType;
import java.util.Collection;

/**
 * XMart Command Logs: every command sent to a vehicle's tracker with its reply, newest first
 * ({@code GET /api/xmart/commandlog?deviceId=1&limit=50}).
 */
@Path("xmart/commandlog")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class XmartCommandLogResource extends BaseResource {

    @GET
    public Collection<XmartCommandLog> get(
            @QueryParam("deviceId") long deviceId, @QueryParam("limit") int limit) throws StorageException {
        permissionsService.checkPermission(Device.class, getUserId(), deviceId);
        int count = limit > 0 ? Math.min(limit, 200) : 50;
        return storage.getObjects(XmartCommandLog.class, new Request(
                new Columns.All(),
                new Condition.Equals("deviceId", deviceId),
                new Order("sendTime", true, count)));
    }

}
