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
package org.traccar.road;

import java.util.Arrays;
import java.util.HashMap;
import java.util.Map;

/**
 * What the road alerts remember about one vehicle (in memory only): the trip, the learned report gap, the speed
 * before (harsh driving), the city, the long-drive timer; and per group of accounts with the same camera settings
 * (Group) the camera budget, the 15 s voice gap and what was already said.
 */
final class RoadTripState {

    static final long DEFAULT_GAP = 10_000;
    static final int GAPS = 9;

    // last position
    protected long lastTime;
    protected double lastLat;
    protected double lastLon;
    protected double lastSpeed;
    protected Boolean lastIgnition;
    protected int lastWay = -1;
    protected long lastPhoneAt;
    private final long[] gaps = new long[GAPS];
    private int gapCount;
    private int gapNext;

    // trip
    protected boolean tripActive;
    protected long tripStart;
    protected long lastMovingTime;
    protected double lastMovingLat;
    protected double lastMovingLon;
    protected long driveStart;
    protected long firstMove;
    protected boolean tripOutsideCity;
    protected boolean usualChecked;

    // city
    protected String city;
    protected RoadCities.City cityEntered;
    protected long cityEnteredAt;

    // speed over the road limit since (0 = not over)
    protected long overSince;

    // harsh driving seen at (0 = none) and kind
    protected long harshAt;
    protected boolean harshBraking;

    // traffic
    protected long lastRushCheck;
    protected Rush rush;
    protected long rushAt;
    protected Usual usual;
    protected long usualAt;

    record Rush(long wayId, double along, String road, int minutes, Suggestion suggestion, boolean destination) {
    }

    record Suggestion(boolean left, String road, int minutes, String mapsUrl) {
    }

    record Usual(String place, int minutes) {
    }

    protected final Map<String, Group> groups = new HashMap<>();

    /** a camera spot as one account group saw it */
    static final class Mark {
        protected final long time;
        protected final double course;     // travel direction when the camera was first seen (deg, -1 unknown)
        protected boolean told;
        protected boolean speedTold;
        protected boolean reminder;

        Mark(long time) {
            this(time, -1);
        }

        Mark(long time, double course) {
            this.time = time;
            this.course = course;
        }
    }

    static final class Group {
        protected int budget;              // normal camera alerts given this trip
        protected long lastCameraAlert;    // time of the last camera alert (0 = none this trip)
        protected boolean summarySaid;
        protected boolean beltSaid;
        protected long lastVoice;
        protected final Map<String, Long> said = new HashMap<>();   // key -> time said (repeat blocks)
        protected final Map<String, Mark> spots = new HashMap<>();  // camera point id -> mark (15 min)

        void newTrip() {
            budget = 0;
            lastCameraAlert = 0;
            summarySaid = false;
            beltSaid = false;
        }

        /** said within the last block milliseconds */
        boolean blocked(String key, long time, long block) {
            Long at = said.get(key);
            return at != null && time - at < block;
        }

        Long saidAt(String key) {
            return said.get(key);
        }

        void cleanup(long time) {
            said.values().removeIf(at -> time - at > 3 * 3600_000L);
            spots.values().removeIf(mark -> time - mark.time > 15 * 60_000L);
        }
    }

    void addGap(long gap) {
        if (gap <= 0 || gap > 5 * 60_000) {
            return;
        }
        gaps[gapNext] = gap;
        gapNext = (gapNext + 1) % GAPS;
        gapCount = Math.min(GAPS, gapCount + 1);
    }

    /** median of the last report gaps (1-60 s), 10 s until a few are known */
    long reportGap() {
        if (gapCount < 3) {
            return DEFAULT_GAP;
        }
        long[] copy = Arrays.copyOf(gaps, gapCount);
        Arrays.sort(copy);
        return Math.max(1000, Math.min(60_000, copy[gapCount / 2]));
    }

    void newTrip(long time, boolean outsideCity) {
        tripActive = true;
        tripStart = time;
        firstMove = 0;
        tripOutsideCity = outsideCity;
        usualChecked = false;
        overSince = 0;
        usual = null;
        rush = null;
        groups.values().forEach(Group::newTrip);
    }
}
