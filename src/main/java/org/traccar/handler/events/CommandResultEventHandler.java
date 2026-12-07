/*
 * Copyright 2016 - 2024 Anton Tananaev (anton@traccar.org)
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
package org.traccar.handler.events;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.traccar.model.Event;
import org.traccar.model.Position;
import org.traccar.model.XmartCommandLog;
import org.traccar.storage.Storage;
import org.traccar.storage.StorageException;
import org.traccar.storage.query.Columns;
import org.traccar.storage.query.Condition;
import org.traccar.storage.query.Order;
import org.traccar.storage.query.Request;

import jakarta.inject.Inject;
import java.util.Date;
import java.util.List;

public class CommandResultEventHandler extends BaseEventHandler {

    private static final Logger LOGGER = LoggerFactory.getLogger(CommandResultEventHandler.class);

    // a reply belongs to the newest command still waiting that was sent in the last 30 minutes
    private static final long REPLY_WINDOW_MS = 30 * 60_000L;

    private final Storage storage;

    @Inject
    public CommandResultEventHandler(Storage storage) {
        this.storage = storage;
    }

    // XMart Command Logs: put the tracker's reply on the command it answers (or log it on its own)
    private void logReply(long deviceId, String result) {
        if (storage == null) {
            return;
        }
        try {
            Date now = new Date();
            List<XmartCommandLog> waiting = storage.getObjects(XmartCommandLog.class, new Request(
                    new Columns.All(),
                    Condition.merge(List.of(
                            new Condition.Equals("deviceId", deviceId),
                            new Condition.Compare("sendTime", ">=", new Date(now.getTime() - REPLY_WINDOW_MS)))),
                    new Order("sendTime", true, 10)));
            XmartCommandLog log = waiting.stream()
                    .filter(item -> item.getResponse() == null)
                    .findFirst().orElse(null);
            if (log == null) {
                log = new XmartCommandLog();
                log.setDeviceId(deviceId);
                log.setName("Tracker message");
                log.setContent("");
                log.setAccount("Tracker");
                log.setSendTime(now);
            }
            log.setStatus(XmartCommandLog.STATUS_SUCCESS);
            log.setResponse(XmartCommandLog.trim(result, 4000));
            log.setResponseTime(now);
            if (log.getId() == 0) {
                storage.addObject(log, new Request(new Columns.Exclude("id")));
            } else {
                storage.updateObject(log, new Request(
                        new Columns.Include("status", "response", "responseTime"),
                        new Condition.Equals("id", log.getId())));
            }
        } catch (StorageException | RuntimeException e) {
            LOGGER.warn("Command reply log failed", e);
        }
    }

    @Override
    public void onPosition(Position position, Callback callback) {
        Object commandResult = position.getAttributes().get(Position.KEY_RESULT);
        if (commandResult != null) {
            Event event = new Event(Event.TYPE_COMMAND_RESULT, position);
            event.set(Position.KEY_RESULT, (String) commandResult);
            logReply(position.getDeviceId(), (String) commandResult);
            callback.eventDetected(event);
        }
    }

}
