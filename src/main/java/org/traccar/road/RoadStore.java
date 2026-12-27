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
import jakarta.inject.Singleton;
import java.util.List;

/**
 * OWNED BY the server-API agent. Everything the road alerts keep on disk (media/road/): camera data versions
 * (bundled road/cameras-*.csv + admin points), OSM points (road/points.json), user reports, admin broadcasts,
 * the speed table and the server settings. The engine only reads through the methods below.
 */
@Singleton
public class RoadStore {

    /** every active point now: cameras of the active data version + admin points + OSM points + live reports
     *  (police 3 h) + active broadcasts. Expired ones left out. */
    public List<RoadPoint> points() {
        return List.of();
    }

    /** grows by one whenever points() would return something different (engine rebuilds its grid then) */
    public long revision() {
        return 0;
    }

    /** bundled speed table merged with admin edits */
    public List<RoadLimitRule> limits() {
        return List.of();
    }

    public RoadSettings settings() {
        return new RoadSettings();
    }
}
