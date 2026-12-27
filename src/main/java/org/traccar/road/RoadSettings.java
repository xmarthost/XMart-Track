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
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

/** Server-wide road alert settings (admin), kept in media/road/settings.json. */
public class RoadSettings {

    private int tolerance = 5;                       // km/h over the limit before "over speed"
    private Map<String, int[]> defaults = new HashMap<>(); // OSM highway type -> {car, heavy}
    private Set<String> serverOff = new HashSet<>(); // feature keys off for everyone
    private String trafficProvider = "fleet";        // fleet / tomtom / google
    private String trafficKey;                       // never sent back to clients
    private int monthlyCap = 0;                      // paid traffic calls per month, 0 = none
    private int dataVersion = 1;                     // active camera data version

    public int getTolerance() {
        return tolerance;
    }

    public void setTolerance(int tolerance) {
        this.tolerance = tolerance;
    }

    public Map<String, int[]> getDefaults() {
        return defaults;
    }

    public void setDefaults(Map<String, int[]> defaults) {
        this.defaults = defaults;
    }

    public Set<String> getServerOff() {
        return serverOff;
    }

    public void setServerOff(Set<String> serverOff) {
        this.serverOff = serverOff;
    }

    public String getTrafficProvider() {
        return trafficProvider;
    }

    public void setTrafficProvider(String trafficProvider) {
        this.trafficProvider = trafficProvider;
    }

    public String getTrafficKey() {
        return trafficKey;
    }

    public void setTrafficKey(String trafficKey) {
        this.trafficKey = trafficKey;
    }

    public int getMonthlyCap() {
        return monthlyCap;
    }

    public void setMonthlyCap(int monthlyCap) {
        this.monthlyCap = monthlyCap;
    }

    public int getDataVersion() {
        return dataVersion;
    }

    public void setDataVersion(int dataVersion) {
        this.dataVersion = dataVersion;
    }
}
