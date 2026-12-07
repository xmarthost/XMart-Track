/*
 * Copyright 2015 - 2026 Anton Tananaev (anton@traccar.org)
 * Copyright 2016 Gabor Somogyi (gabor.g.somogyi@gmail.com)
 * Copyright 2017 Andrey Kunitsyn (andrey@traccar.org)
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

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.traccar.BaseProtocol;
import org.traccar.ServerManager;
import org.traccar.api.ExtendedObjectResource;
import org.traccar.command.CommandSender;
import org.traccar.command.CommandSenderManager;
import org.traccar.database.CommandsManager;
import org.traccar.helper.LogAction;
import org.traccar.helper.model.DeviceUtil;
import org.traccar.model.Command;
import org.traccar.model.Device;
import org.traccar.model.Group;
import org.traccar.model.Position;
import org.traccar.model.QueuedCommand;
import org.traccar.model.Typed;
import org.traccar.model.User;
import org.traccar.model.UserRestrictions;
import org.traccar.model.XmartCommandLog;
import org.traccar.storage.StorageException;
import org.traccar.storage.query.Columns;
import org.traccar.storage.query.Condition;
import org.traccar.storage.query.Order;
import org.traccar.storage.query.Request;

import jakarta.inject.Inject;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.Context;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import java.lang.reflect.Field;
import java.lang.reflect.Modifier;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Date;
import java.util.List;

@Path("commands")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class CommandResource extends ExtendedObjectResource<Command> {

    public static final String KEY_NO_FUEL_CUT = "xm.rights.noFuelCut";

    private static final Logger LOGGER = LoggerFactory.getLogger(CommandResource.class);

    @Inject
    private CommandsManager commandsManager;

    @Inject
    private ServerManager serverManager;

    @Inject
    private LogAction actionLogger;

    @Inject
    private CommandSenderManager commandSenderManager;

    @Context
    private HttpServletRequest request;

    public CommandResource() {
        super(Command.class, "description", List.of("description"));
    }

    private BaseProtocol getDeviceProtocol(long deviceId) throws StorageException {
        Position position = storage.getObject(Position.class, new Request(
                new Columns.All(), new Condition.LatestPositions(deviceId)));
        if (position != null) {
            return serverManager.getProtocol(position.getProtocol());
        } else {
            return null;
        }
    }

    @GET
    @Path("send")
    public Collection<Command> get(@QueryParam("deviceId") long deviceId) throws StorageException {
        permissionsService.checkPermission(Device.class, getUserId(), deviceId);
        BaseProtocol protocol = getDeviceProtocol(deviceId);

        var commands = storage.getObjects(baseClass, new Request(
                new Columns.All(),
                Condition.merge(List.of(
                        new Condition.Permission(User.class, getUserId(), baseClass),
                        new Condition.Permission(Device.class, deviceId, baseClass)
                )),
                new Order("description")));

        return commands.stream().filter(command -> {
            String type = command.getType();
            if (protocol != null) {
                return command.getTextChannel() && protocol.getSupportedTextCommands().contains(type)
                        || !command.getTextChannel() && protocol.getSupportedDataCommands().contains(type);
            } else {
                return type.equals(Command.TYPE_CUSTOM);
            }
        }).toList();
    }

    // XMart: a dealer can stop a customer from cutting fuel (user attribute xm.rights.noFuelCut)
    static boolean isFuelCut(Command command) {
        if (Command.TYPE_ENGINE_STOP.equals(command.getType())) {
            return true;
        }
        if (Command.TYPE_CUSTOM.equals(command.getType())) {
            String data = command.getString(Command.KEY_DATA);
            return data != null
                    && data.replaceAll("\\s", "").toUpperCase().matches("^(RELAY,[12]#?|DYD.*|STOPENGINE.*)");
        }
        return false;
    }

    private void checkFuelCut(Command command) throws StorageException {
        User user = permissionsService.getUser(getUserId());
        if (user != null && !user.getAdministrator() && user.getUserLimit() == 0
                && user.getBoolean(KEY_NO_FUEL_CUT) && isFuelCut(command)) {
            throw new SecurityException("Fuel cut is switched off for this account by your dealer");
        }
    }

    // XMart: Command Logs in the app (name, content, account, time; the reply is added when it arrives)
    private void logCommand(Command command, String label, boolean queued) {
        try {
            User user = permissionsService.getUser(getUserId());
            XmartCommandLog log = new XmartCommandLog();
            log.setDeviceId(command.getDeviceId());
            log.setUserId(getUserId());
            String content = Command.TYPE_CUSTOM.equals(command.getType())
                    ? command.getString(Command.KEY_DATA) : command.getType();
            log.setName(XmartCommandLog.trim(label != null && !label.isBlank() ? label : command.getType(), 128));
            log.setContent(XmartCommandLog.trim(content, 512));
            log.setAccount(XmartCommandLog.trim(user != null
                    ? (user.getName() != null && !user.getName().isBlank() ? user.getName() : user.getEmail())
                    : null, 128));
            log.setSendTime(new Date());
            log.setStatus(queued ? XmartCommandLog.STATUS_QUEUED : XmartCommandLog.STATUS_SENT);
            log.setId(storage.addObject(log, new Request(new Columns.Exclude("id"))));
        } catch (StorageException | RuntimeException e) {
            LOGGER.warn("Command log failed", e);
        }
    }

    @POST
    @Path("send")
    public Response send(
            Command entity, @QueryParam("groupId") long groupId,
            @QueryParam("label") String label) throws Exception {
        if (entity.getId() > 0) {
            permissionsService.checkPermission(baseClass, getUserId(), entity.getId());
            long deviceId = entity.getDeviceId();
            entity = storage.getObject(baseClass, new Request(
                    new Columns.All(), new Condition.Equals("id", entity.getId())));
            entity.setDeviceId(deviceId);
        } else {
            permissionsService.checkRestriction(getUserId(), UserRestrictions::getLimitCommands);
        }
        checkFuelCut(entity);

        if (groupId > 0) {
            permissionsService.checkPermission(Group.class, getUserId(), groupId);
            var devices = DeviceUtil.getAccessibleDevices(storage, getUserId(), List.of(), List.of(groupId));
            List<QueuedCommand> queuedCommands = new ArrayList<>();
            for (Device device : devices) {
                Command command = QueuedCommand.fromCommand(entity).toCommand();
                command.setDeviceId(device.getId());
                QueuedCommand queuedCommand = commandsManager.sendCommand(command);
                if (queuedCommand != null) {
                    queuedCommands.add(queuedCommand);
                }
            }
            if (!queuedCommands.isEmpty()) {
                return Response.accepted(queuedCommands).build();
            }
        } else {
            permissionsService.checkPermission(Device.class, getUserId(), entity.getDeviceId());
            QueuedCommand queuedCommand = commandsManager.sendCommand(entity);
            logCommand(entity, label, queuedCommand != null);
            if (queuedCommand != null) {
                return Response.accepted(queuedCommand).build();
            }
        }

        actionLogger.command(request, getUserId(), groupId, entity.getDeviceId(), entity.getType());
        return Response.ok(entity).build();
    }

    @GET
    @Path("types")
    public Collection<Typed> get(
            @QueryParam("deviceId") long deviceId,
            @QueryParam("textChannel") boolean textChannel) throws StorageException {
        if (deviceId != 0) {
            permissionsService.checkPermission(Device.class, getUserId(), deviceId);

            Device device = storage.getObject(Device.class, new Request(
                    new Columns.All(), new Condition.Equals("id", deviceId)));
            CommandSender sender = commandSenderManager.getSender(device);
            if (sender != null) {
                return sender.getSupportedCommands().stream().map(Typed::new).toList();
            }

            BaseProtocol protocol = getDeviceProtocol(deviceId);
            if (protocol != null) {
                if (textChannel) {
                    return protocol.getSupportedTextCommands().stream().map(Typed::new).toList();
                } else {
                    return protocol.getSupportedDataCommands().stream().map(Typed::new).toList();
                }
            } else {
                return List.of(new Typed(Command.TYPE_CUSTOM));
            }
        } else {
            List<Typed> result = new ArrayList<>();
            Field[] fields = Command.class.getDeclaredFields();
            for (Field field : fields) {
                if (Modifier.isStatic(field.getModifiers()) && field.getName().startsWith("TYPE_")) {
                    try {
                        result.add(new Typed(field.get(null).toString()));
                    } catch (IllegalArgumentException | IllegalAccessException error) {
                        LOGGER.warn("Get command types error", error);
                    }
                }
            }
            return result;
        }
    }

}
