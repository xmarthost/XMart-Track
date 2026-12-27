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

/**
 * One point the road alerts know: a camera, breaker, school, toll plaza, railway crossing, dangerous turn,
 * a police speed check reported by a user, an admin broadcast (closure / fog / danger area) and so on.
 * Plain bean so Jackson reads and writes it (media/road/*.json).
 */
public class RoadPoint {

    // types
    public static final String CAMERA = "camera";
    public static final String BREAKER = "breaker";
    public static final String SCHOOL = "school";
    public static final String HOSPITAL = "hospital";
    public static final String TOLL = "toll";
    public static final String RAILWAY = "railway";
    public static final String DANGER = "danger";
    public static final String POLICE = "police";
    public static final String CLOSURE = "closure";
    public static final String FOG = "fog";
    public static final String SLOW = "slow"; // fixed lower-limit point (toll lanes, Salt Range descent)

    private String id;           // "lhr-12", "adm-1735300000000", "osm-n123", "rep-..."
    private String type;
    private double latitude;
    private double longitude;
    private double heading = -1; // direction of travel the point applies to (deg); -1 = both directions
    private int limit;           // km/h at this point, 0 = unknown
    private boolean important;   // camera always told (red light / e-challan chowk)
    private boolean active = true;
    private String source;       // mapillary / kartaview / osm / admin / user
    private String city;         // Lahore / Islamabad / Rawalpindi / Motorway
    private String name;         // e.g. toll plaza name, school name
    private String note;
    private String photo;        // link or media/road/photos/<id>.jpg name
    private String kind;         // camera: pole / gantry / dome
    private int radius;          // m, for areas (closure / fog / school zone); 0 = a point
    private String message;      // admin broadcast text (Roman Urdu / Urdu), spoken as is
    private long added;          // ms
    private long addedBy;        // user id, 0 = data
    private long expires;        // ms, 0 = never (police reports: 3 h)

    public String getId() {
        return id;
    }

    public void setId(String id) {
        this.id = id;
    }

    public String getType() {
        return type;
    }

    public void setType(String type) {
        this.type = type;
    }

    public double getLatitude() {
        return latitude;
    }

    public void setLatitude(double latitude) {
        this.latitude = latitude;
    }

    public double getLongitude() {
        return longitude;
    }

    public void setLongitude(double longitude) {
        this.longitude = longitude;
    }

    public double getHeading() {
        return heading;
    }

    public void setHeading(double heading) {
        this.heading = heading;
    }

    public int getLimit() {
        return limit;
    }

    public void setLimit(int limit) {
        this.limit = limit;
    }

    public boolean getImportant() {
        return important;
    }

    public void setImportant(boolean important) {
        this.important = important;
    }

    public boolean getActive() {
        return active;
    }

    public void setActive(boolean active) {
        this.active = active;
    }

    public String getSource() {
        return source;
    }

    public void setSource(String source) {
        this.source = source;
    }

    public String getCity() {
        return city;
    }

    public void setCity(String city) {
        this.city = city;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getNote() {
        return note;
    }

    public void setNote(String note) {
        this.note = note;
    }

    public String getPhoto() {
        return photo;
    }

    public void setPhoto(String photo) {
        this.photo = photo;
    }

    public String getKind() {
        return kind;
    }

    public void setKind(String kind) {
        this.kind = kind;
    }

    public int getRadius() {
        return radius;
    }

    public void setRadius(int radius) {
        this.radius = radius;
    }

    public String getMessage() {
        return message;
    }

    public void setMessage(String message) {
        this.message = message;
    }

    public long getAdded() {
        return added;
    }

    public void setAdded(long added) {
        this.added = added;
    }

    public long getAddedBy() {
        return addedBy;
    }

    public void setAddedBy(long addedBy) {
        this.addedBy = addedBy;
    }

    public long getExpires() {
        return expires;
    }

    public void setExpires(long expires) {
        this.expires = expires;
    }
}
