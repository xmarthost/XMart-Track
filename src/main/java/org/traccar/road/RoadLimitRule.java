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
import java.util.List;

/**
 * One row of the official speed table (docs/PLAN-AI-VOICE-ROAD-ALERTS.md 2A): roads matched by name (regex,
 * case-insensitive) and/or ref, optionally only inside a city / box. Bundled in road/speed-limits.json,
 * admin edits in media/road/speed-limits.json.
 */
public class RoadLimitRule {

    private String id;
    private String road;          // label shown to the admin, e.g. "Lahore Canal Road"
    private List<String> names;   // regexes on OSM name / name:en
    private List<String> refs;    // OSM ref values, e.g. "M-2"
    private List<String> highways; // OSM highway types (for city defaults), empty = any
    private String city;          // Lahore / Islamabad / Rawalpindi / null = anywhere
    private double[] box;         // optional {south, north, west, east}
    private int car;              // km/h
    private int heavy;            // km/h
    private int priority;         // higher wins when several rows match
    private String source;
    private String status;        // confirmed / to confirm / default
    private String checked;       // yyyy-MM-dd

    public String getId() {
        return id;
    }

    public void setId(String id) {
        this.id = id;
    }

    public String getRoad() {
        return road;
    }

    public void setRoad(String road) {
        this.road = road;
    }

    public List<String> getNames() {
        return names;
    }

    public void setNames(List<String> names) {
        this.names = names;
    }

    public List<String> getRefs() {
        return refs;
    }

    public void setRefs(List<String> refs) {
        this.refs = refs;
    }

    public List<String> getHighways() {
        return highways;
    }

    public void setHighways(List<String> highways) {
        this.highways = highways;
    }

    public String getCity() {
        return city;
    }

    public void setCity(String city) {
        this.city = city;
    }

    public double[] getBox() {
        return box;
    }

    public void setBox(double[] box) {
        this.box = box;
    }

    public int getCar() {
        return car;
    }

    public void setCar(int car) {
        this.car = car;
    }

    public int getHeavy() {
        return heavy;
    }

    public void setHeavy(int heavy) {
        this.heavy = heavy;
    }

    public int getPriority() {
        return priority;
    }

    public void setPriority(int priority) {
        this.priority = priority;
    }

    public String getSource() {
        return source;
    }

    public void setSource(String source) {
        this.source = source;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public String getChecked() {
        return checked;
    }

    public void setChecked(String checked) {
        this.checked = checked;
    }
}
