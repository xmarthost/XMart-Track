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
import org.traccar.model.Position;
import org.traccar.road.RoadAlertEngine;

import jakarta.inject.Inject;

/**
 * XMart road alerts: hands every live position (valid fix, not outdated, not an old buffered one) to the road
 * alert engine, which decides on its own thread. Never stops or slows the position pipeline.
 */
public class XmartRoadHandler extends BasePositionHandler {

    private static final Logger LOGGER = LoggerFactory.getLogger(XmartRoadHandler.class);

    static final long MAX_AGE = 3 * 60_000;

    private final RoadAlertEngine engine;
    private volatile long lastWarning;

    @Inject
    public XmartRoadHandler(RoadAlertEngine engine) {
        this.engine = engine;
    }

    static boolean live(Position position, long now) {
        return position.getDeviceId() > 0 && !position.getOutdated() && position.getValid()
                && position.getFixTime() != null && Math.abs(now - position.getFixTime().getTime()) < MAX_AGE;
    }

    @Override
    public void onPosition(Position position, Callback callback) {
        try {
            if (live(position, System.currentTimeMillis())) {
                engine.onPosition(position);
            }
        } catch (Throwable e) {
            long now = System.currentTimeMillis();
            if (now - lastWarning > 60_000) {
                lastWarning = now;
                LOGGER.warn("Road alerts failed", e);
            } else {
                LOGGER.debug("Road alerts failed", e);
            }
        }
        callback.processed(false);
    }
}
