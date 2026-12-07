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
package org.traccar.handler;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.traccar.BaseProtocol;
import org.traccar.ServerManager;
import org.traccar.database.CommandsManager;
import org.traccar.helper.UnitsConverter;
import org.traccar.model.Command;
import org.traccar.model.Event;
import org.traccar.model.Geofence;
import org.traccar.model.Position;
import org.traccar.model.XmartCommandLog;
import org.traccar.session.cache.CacheManager;
import org.traccar.storage.Storage;
import org.traccar.storage.query.Columns;
import org.traccar.storage.query.Request;

import jakarta.inject.Inject;
import jakarta.inject.Singleton;
import java.util.Date;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * XMart: a geofence with "cut the engine when the vehicle leaves" ({@code xmCutOnExit}) stops the engine
 * after a geofence exit. Like the trackers' own safe cut-off, the command is sent only once the vehicle
 * is at walking speed (20 km/h or slower); until then it waits (at most 2 hours, cancelled if the
 * vehicle comes back inside).
 */
@Singleton
public class XmartGeofenceCut {

    public static final String KEY_CUT_ON_EXIT = "xmCutOnExit";
    public static final String KEY_PAUSED = "xmPaused";
    public static final double SAFE_SPEED_KMH = 20;
    private static final long MAX_WAIT_MS = 2 * 3600_000L;

    private static final Logger LOGGER = LoggerFactory.getLogger(XmartGeofenceCut.class);

    private record Pending(long geofenceId, String geofenceName, long since) {
    }

    private final Map<Long, Pending> pending = new ConcurrentHashMap<>();

    private final CacheManager cacheManager;
    private final CommandsManager commandsManager;
    private final ServerManager serverManager;
    private final Storage storage;

    @Inject
    public XmartGeofenceCut(
            CacheManager cacheManager, CommandsManager commandsManager, ServerManager serverManager, Storage storage) {
        this.cacheManager = cacheManager;
        this.commandsManager = commandsManager;
        this.serverManager = serverManager;
        this.storage = storage;
    }

    public static boolean wantsCut(Geofence geofence) {
        return geofence != null && geofence.getBoolean(KEY_CUT_ON_EXIT) && !geofence.getBoolean(KEY_PAUSED);
    }

    public static boolean safeSpeed(Position position) {
        return UnitsConverter.kphFromKnots(position.getSpeed()) <= SAFE_SPEED_KMH;
    }

    public void onEvent(Event event, Position position) {
        if (!Event.TYPE_GEOFENCE_EXIT.equals(event.getType())) {
            return;
        }
        Geofence geofence = cacheManager.getObject(Geofence.class, event.getGeofenceId());
        if (wantsCut(geofence)) {
            pending.put(event.getDeviceId(),
                    new Pending(geofence.getId(), geofence.getName(), System.currentTimeMillis()));
            LOGGER.info("Geofence {} left by device {}: engine cut-off waits for safe speed",
                    geofence.getId(), event.getDeviceId());
        }
    }

    public void onPosition(Position position) {
        Pending item = pending.get(position.getDeviceId());
        if (item == null) {
            return;
        }
        boolean inside = position.getGeofenceIds() != null && position.getGeofenceIds().contains(item.geofenceId());
        if (inside || System.currentTimeMillis() - item.since() > MAX_WAIT_MS) {
            pending.remove(position.getDeviceId());
            return;
        }
        if (safeSpeed(position)) {
            pending.remove(position.getDeviceId());
            cut(position, item);
        }
    }

    private void cut(Position position, Pending item) {
        Command command = new Command();
        command.setDeviceId(position.getDeviceId());
        BaseProtocol protocol = position.getProtocol() != null
                ? serverManager.getProtocol(position.getProtocol()) : null;
        if (protocol == null || protocol.getSupportedDataCommands().contains(Command.TYPE_ENGINE_STOP)) {
            command.setType(Command.TYPE_ENGINE_STOP);
        } else {
            command.setType(Command.TYPE_CUSTOM);
            command.set(Command.KEY_DATA, "RELAY,2#"); // safe cut: the tracker waits for < 20 km/h too
        }
        boolean queued = false;
        try {
            queued = commandsManager.sendCommand(command) != null;
            LOGGER.info("Geofence {} engine cut-off sent to device {}", item.geofenceId(), position.getDeviceId());
        } catch (Exception e) {
            LOGGER.warn("Geofence engine cut-off failed for device {}", position.getDeviceId(), e);
            return;
        }
        try {
            XmartCommandLog log = new XmartCommandLog();
            log.setDeviceId(position.getDeviceId());
            log.setName("Engine Cut Off (left geofence)");
            log.setContent(Command.TYPE_CUSTOM.equals(command.getType())
                    ? command.getString(Command.KEY_DATA) : command.getType());
            log.setAccount(XmartCommandLog.trim("Geofence: " + item.geofenceName(), 128));
            log.setSendTime(new Date());
            log.setStatus(queued ? XmartCommandLog.STATUS_QUEUED : XmartCommandLog.STATUS_SENT);
            storage.addObject(log, new Request(new Columns.Exclude("id")));
        } catch (Exception e) {
            LOGGER.warn("Geofence cut-off log failed", e);
        }
    }

}
