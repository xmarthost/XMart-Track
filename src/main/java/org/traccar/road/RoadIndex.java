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

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Supplier;

/**
 * In-memory grid of the road points (cameras, breakers, schools, police reports...) of RoadStore, rebuilt when
 * RoadStore.revision() changes; finds the points on the road ahead and the broadcast areas the road ahead enters.
 */
public final class RoadIndex {

    public static final double CORRIDOR = 40;
    static final double HEADING_TOLERANCE = 45;
    static final double STRAIGHT_CONE = 35;

    /** a point on the road ahead: along = metres from the vehicle along the road */
    public record Ahead(RoadPoint point, double along, double lateral) {
    }

    /** points close together on the road (e.g. cameras under 300 m apart) told as one */
    public record Spot(List<Ahead> members) {

        public double along() {
            return members.get(0).along();
        }

        public double lastAlong() {
            return members.get(members.size() - 1).along();
        }

        public String key() {
            return members.get(0).point().getId();
        }

        public boolean important() {
            return members.stream().anyMatch(a -> a.point().getImportant());
        }

        /** lowest known limit of the members, 0 when none */
        public int limit() {
            return members.stream().mapToInt(a -> a.point().getLimit()).filter(l -> l > 0).min().orElse(0);
        }

        public RoadPoint first() {
            return members.get(0).point();
        }
    }

    private record Snapshot(long revision, Map<Long, List<RoadPoint>> grid, List<RoadPoint> areas) {
    }

    private final Supplier<List<RoadPoint>> points;
    private final Supplier<Long> revision;
    private volatile Snapshot snapshot;

    public RoadIndex(RoadStore store) {
        this(store::points, store::revision);
    }

    RoadIndex(Supplier<List<RoadPoint>> points, Supplier<Long> revision) {
        this.points = points;
        this.revision = revision;
    }

    static boolean area(RoadPoint point) {
        return point.getRadius() > 0 && (RoadPoint.CLOSURE.equals(point.getType())
                || RoadPoint.FOG.equals(point.getType()) || RoadPoint.DANGER.equals(point.getType()));
    }

    private Snapshot current() {
        long now = revision.get();
        Snapshot s = snapshot;
        if (s != null && s.revision() == now) {
            return s;
        }
        synchronized (this) {
            s = snapshot;
            if (s != null && s.revision() == now) {
                return s;
            }
            Map<Long, List<RoadPoint>> grid = new HashMap<>();
            List<RoadPoint> areas = new ArrayList<>();
            List<RoadPoint> all = points.get();
            if (all != null) {
                for (RoadPoint point : all) {
                    if (point == null || !point.getActive() || point.getType() == null) {
                        continue;
                    }
                    if (area(point)) {
                        areas.add(point);
                    } else {
                        grid.computeIfAbsent(RoadGraph.cell(point.getLatitude(), point.getLongitude()),
                                k -> new ArrayList<>()).add(point);
                    }
                }
            }
            s = new Snapshot(now, grid, areas);
            snapshot = s;
            return s;
        }
    }

    static boolean headingMatches(RoadPoint point, double travel) {
        return point.getHeading() < 0 || RoadGraph.angleDiff(point.getHeading(), travel) <= HEADING_TOLERANCE;
    }

    static boolean live(RoadPoint point, long time) {
        return point.getActive() && (point.getExpires() <= 0 || point.getExpires() > time);
    }

    /** points within the corridor of the path ahead, facing the travel direction, sorted by distance */
    public List<Ahead> ahead(RoadAhead.Path path, long time) {
        Snapshot s = current();
        List<Ahead> result = new ArrayList<>();
        if (s.grid().isEmpty() || path.size() < 2) {
            return result;
        }
        Set<Long> cells = new HashSet<>();
        for (int i = 0; i + 1 < path.size(); i++) {
            double length = path.distance(i + 1) - path.distance(i);
            int steps = Math.max(1, (int) Math.ceil(length / 100));
            for (int k = 0; k <= steps; k++) {
                double f = (double) k / steps;
                double lat = path.latitude(i) + (path.latitude(i + 1) - path.latitude(i)) * f;
                double lon = path.longitude(i) + (path.longitude(i + 1) - path.longitude(i)) * f;
                int row = RoadGraph.row(lat);
                int column = RoadGraph.column(lon);
                for (int r = row - 1; r <= row + 1; r++) {
                    for (int c = column - 1; c <= column + 1; c++) {
                        cells.add(RoadGraph.cell(r, c));
                    }
                }
            }
        }
        double startLat = path.latitude(0);
        double startLon = path.longitude(0);
        double course = RoadGraph.bearing(startLat, startLon, path.latitude(1), path.longitude(1));
        for (long cell : cells) {
            List<RoadPoint> list = s.grid().get(cell);
            if (list == null) {
                continue;
            }
            for (RoadPoint point : list) {
                if (!live(point, time)) {
                    continue;
                }
                RoadAhead.Projection p = path.project(point.getLatitude(), point.getLongitude());
                if (p == null || p.lateral() > CORRIDOR || p.along() <= 0 || !headingMatches(point, p.bearing())) {
                    continue;
                }
                if (path.straight() && p.along() > 30 && RoadGraph.angleDiff(course, RoadGraph.bearing(
                        startLat, startLon, point.getLatitude(), point.getLongitude())) > STRAIGHT_CONE) {
                    continue;
                }
                result.add(new Ahead(point, p.along(), p.lateral()));
            }
        }
        result.sort(Comparator.comparingDouble(Ahead::along));
        return result;
    }

    /** broadcast areas (closure / fog / danger with a radius) the path enters within this distance */
    public List<Ahead> areasAhead(RoadAhead.Path path, double within, long time) {
        Snapshot s = current();
        List<Ahead> result = new ArrayList<>();
        for (RoadPoint area : s.areas()) {
            if (!live(area, time)) {
                continue;
            }
            double lat = area.getLatitude();
            double lon = area.getLongitude();
            if (RoadGraph.distance(path.latitude(0), path.longitude(0), lat, lon) <= area.getRadius()) {
                result.add(new Ahead(area, 0, 0));
                continue;
            }
            for (int i = 0; i + 1 < path.size() && path.distance(i) <= within; i++) {
                double[] p = RoadGraph.project(lat, lon, path.latitude(i), path.longitude(i),
                        path.latitude(i + 1), path.longitude(i + 1));
                if (p[1] <= area.getRadius()) {
                    double along = path.distance(i) + Math.max(0, Math.min(1, p[0])) * p[2];
                    double inside = Math.sqrt(Math.max(0, area.getRadius() * (double) area.getRadius() - p[1] * p[1]));
                    along = Math.max(path.distance(i), along - inside);
                    if (along <= within) {
                        result.add(new Ahead(area, along, p[1]));
                    }
                    break;
                }
            }
        }
        result.sort(Comparator.comparingDouble(Ahead::along));
        return result;
    }

    /** points of these types merged into spots: a point under merge metres after the previous joins its spot */
    public static List<Spot> spots(List<Ahead> ahead, Set<String> types, double merge) {
        List<Spot> result = new ArrayList<>();
        List<Ahead> current = null;
        for (Ahead a : ahead) {
            if (!types.contains(a.point().getType())) {
                continue;
            }
            if (current != null && a.along() - current.get(current.size() - 1).along() < merge) {
                current.add(a);
            } else {
                current = new ArrayList<>();
                current.add(a);
                result.add(new Spot(current));
            }
        }
        return result;
    }
}
