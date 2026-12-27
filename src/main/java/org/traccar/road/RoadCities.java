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

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/** City areas (road/cities.json: Lahore, Islamabad, Rawalpindi): which city a position is in. */
public final class RoadCities {

    private static final Map<String, String> HINDI = Map.of(
            "Lahore", "लाहौर", "Islamabad", "इस्लामाबाद", "Rawalpindi", "रावलपिंडी",
            "Karachi", "कराची", "Faisalabad", "फ़ैसलाबाद", "Multan", "मुल्तान", "Gujranwala", "गुजरांवाला",
            "Peshawar", "पेशावर");

    public record City(String name, String ur, double[] lats, double[] lons) {

        public String hi() {
            return HINDI.getOrDefault(name, name);
        }

        public String urdu() {
            return ur != null && !ur.isBlank() ? ur : name;
        }

        boolean contains(double lat, double lon) {
            boolean inside = false;
            int n = lats.length;
            for (int i = 0, j = n - 1; i < n; j = i++) {
                if ((lats[i] > lat) != (lats[j] > lat)
                        && lon < (lons[j] - lons[i]) * (lat - lats[i]) / (lats[j] - lats[i]) + lons[i]) {
                    inside = !inside;
                }
            }
            return inside;
        }
    }

    private record Area(City city, double south, double north, double west, double east) {
    }

    private final List<Area> areas = new ArrayList<>();

    public RoadCities(List<City> cities) {
        for (City city : cities) {
            if (city.lats().length < 3) {
                continue;
            }
            double s = Double.MAX_VALUE;
            double n = -Double.MAX_VALUE;
            double w = Double.MAX_VALUE;
            double e = -Double.MAX_VALUE;
            for (int i = 0; i < city.lats().length; i++) {
                s = Math.min(s, city.lats()[i]);
                n = Math.max(n, city.lats()[i]);
                w = Math.min(w, city.lons()[i]);
                e = Math.max(e, city.lons()[i]);
            }
            areas.add(new Area(city, s, n, w, e));
        }
    }

    public static RoadCities empty() {
        return new RoadCities(List.of());
    }

    public boolean isEmpty() {
        return areas.isEmpty();
    }

    /** the city at this position, null when outside every city */
    public City at(double lat, double lon) {
        for (Area area : areas) {
            if (lat >= area.south() && lat <= area.north() && lon >= area.west() && lon <= area.east()
                    && area.city().contains(lat, lon)) {
                return area.city();
            }
        }
        return null;
    }

    /** [{ "name": "Lahore", "ur": "لاہور", "polygon": [[lat, lon], ...] }] */
    public static RoadCities load(InputStream input) throws IOException {
        JsonNode root = new ObjectMapper().readTree(input);
        List<City> cities = new ArrayList<>();
        if (root != null && root.isArray()) {
            for (JsonNode node : root) {
                JsonNode polygon = node.path("polygon");
                if (!polygon.isArray()) {
                    continue;
                }
                double[] lats = new double[polygon.size()];
                double[] lons = new double[polygon.size()];
                for (int i = 0; i < polygon.size(); i++) {
                    lats[i] = polygon.get(i).path(0).asDouble();
                    lons[i] = polygon.get(i).path(1).asDouble();
                }
                cities.add(new City(node.path("name").asText(""), node.path("ur").asText(""), lats, lons));
            }
        }
        return new RoadCities(cities);
    }
}
