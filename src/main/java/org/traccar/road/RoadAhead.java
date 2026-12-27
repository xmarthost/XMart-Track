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
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * The road ahead of a vehicle: from its snapped spot, forward along the road map, at each junction the continuation
 * with the smallest bearing change (same name / ref preferred). Without a road map: a straight line along the course.
 */
public final class RoadAhead {

    private RoadAhead() {
    }

    /** a run of the path on one way in one direction (way = -1 on the straight-line fallback) */
    public record Piece(int way, long wayId, int direction, double from, double to, double midLat, double midLon) {

        public double length() {
            return to - from;
        }
    }

    /** where a point lies against the path: distance along it from the vehicle, distance sideways, road bearing */
    public record Projection(double along, double lateral, double bearing) {
    }

    public static final class Path {

        private final double[] lat;
        private final double[] lon;
        private final double[] dist;
        private final List<Piece> pieces;
        private final boolean straight;

        Path(List<double[]> points, List<Piece> pieces, boolean straight) {
            int n = points.size();
            lat = new double[n];
            lon = new double[n];
            dist = new double[n];
            for (int i = 0; i < n; i++) {
                lat[i] = points.get(i)[0];
                lon[i] = points.get(i)[1];
                dist[i] = points.get(i)[2];
            }
            this.pieces = pieces;
            this.straight = straight;
        }

        public boolean straight() {
            return straight;
        }

        public List<Piece> pieces() {
            return pieces;
        }

        public int size() {
            return lat.length;
        }

        public double latitude(int i) {
            return lat[i];
        }

        public double longitude(int i) {
            return lon[i];
        }

        public double distance(int i) {
            return dist[i];
        }

        public double length() {
            return dist[dist.length - 1];
        }

        /** closest place on the path; null for a point behind the vehicle */
        public Projection project(double pLat, double pLon) {
            Projection best = null;
            for (int i = 0; i + 1 < lat.length; i++) {
                double[] p = RoadGraph.project(pLat, pLon, lat[i], lon[i], lat[i + 1], lon[i + 1]);
                if (p[2] <= 0 || i == 0 && p[0] < 0) {
                    continue;
                }
                if (best == null || p[1] < best.lateral()) {
                    double t = Math.max(0, Math.min(1, p[0]));
                    best = new Projection(dist[i] + t * p[2], p[1],
                            RoadGraph.bearing(lat[i], lon[i], lat[i + 1], lon[i + 1]));
                }
            }
            return best;
        }

        /** the point at this distance along the path */
        public double[] pointAt(double along) {
            for (int i = 0; i + 1 < lat.length; i++) {
                if (along <= dist[i + 1] || i + 2 == lat.length) {
                    double span = dist[i + 1] - dist[i];
                    double t = span > 0 ? Math.max(0, Math.min(1, (along - dist[i]) / span)) : 0;
                    return new double[] {lat[i] + (lat[i + 1] - lat[i]) * t, lon[i] + (lon[i + 1] - lon[i]) * t};
                }
            }
            return new double[] {lat[0], lon[0]};
        }

        public Piece pieceAt(double along) {
            for (Piece piece : pieces) {
                if (along <= piece.to()) {
                    return piece;
                }
            }
            return pieces.isEmpty() ? null : pieces.get(pieces.size() - 1);
        }
    }

    private static Piece piece(List<double[]> points, RoadGraph graph, int way, int direction, double from,
            double to) {
        Path tmp = new Path(points, List.of(), false);
        double[] mid = tmp.pointAt((from + to) / 2);
        return new Piece(way, way >= 0 ? graph.way(way).id() : 0, direction, from, to, mid[0], mid[1]);
    }

    private static boolean sameRoad(RoadGraph.Way a, RoadGraph.Way b) {
        if (a == b) {
            return true;
        }
        if (a.name() != null && !a.name().isBlank() && a.name().equalsIgnoreCase(b.name())) {
            return true;
        }
        return a.ref() != null && !a.ref().isBlank() && a.ref().equalsIgnoreCase(b.ref());
    }

    /** walks the road map forward from the snapped spot, up to about this many metres */
    public static Path walk(RoadGraph graph, RoadGraph.Snap snap, double meters) {
        List<double[]> points = new ArrayList<>();
        List<Piece> pieces = new ArrayList<>();
        points.add(new double[] {snap.latitude(), snap.longitude(), 0});
        int w = snap.way();
        int direction = snap.direction();
        int index = direction > 0 ? snap.segment() + 1 : snap.segment();
        double total = 0;
        double pieceStart = 0;
        double previousLat = snap.latitude();
        double previousLon = snap.longitude();
        double previousBearing = snap.bearing();
        Set<Integer> visited = new HashSet<>();
        for (int guard = 0; guard < 20_000; guard++) {
            int node = graph.way(w).nodes()[index];
            double nodeLat = graph.latitude(node);
            double nodeLon = graph.longitude(node);
            total += RoadGraph.distance(previousLat, previousLon, nodeLat, nodeLon);
            points.add(new double[] {nodeLat, nodeLon, total});
            if (total >= meters || !visited.add(node)) {
                break;
            }
            // continuation: same way onwards, or another way at this junction, smallest bearing change wins
            int bestWay = -1;
            int bestIndex = -1;
            int bestDirection = 0;
            double bestScore = Double.MAX_VALUE;
            RoadGraph.Way current = graph.way(w);
            for (int[] at : graph.waysAt(node)) {
                RoadGraph.Way way = graph.way(at[0]);
                for (int d = -1; d <= 1; d += 2) {
                    int next = at[1] + d;
                    if (next < 0 || next >= way.nodes().length
                            || d > 0 && way.oneway() == -1 || d < 0 && way.oneway() == 1) {
                        continue;
                    }
                    if (at[0] == w && d != direction) {
                        continue; // no U-turn on the same way
                    }
                    int nextNode = way.nodes()[next];
                    double nextBearing = RoadGraph.bearing(nodeLat, nodeLon,
                            graph.latitude(nextNode), graph.longitude(nextNode));
                    double change = RoadGraph.angleDiff(previousBearing, nextBearing);
                    if (change > 100) {
                        continue;
                    }
                    double score = change + (sameRoad(current, way) ? 0 : 30)
                            + (way.link() && !current.link() ? 20 : 0);
                    if (score < bestScore) {
                        bestScore = score;
                        bestWay = at[0];
                        bestIndex = next;
                        bestDirection = d;
                    }
                }
            }
            if (bestWay < 0) {
                break;
            }
            if (bestWay != w || bestDirection != direction) {
                if (total > pieceStart) {
                    pieces.add(piece(points, graph, w, direction, pieceStart, total));
                }
                pieceStart = total;
            }
            int nextNode = graph.way(bestWay).nodes()[bestIndex];
            previousBearing = RoadGraph.bearing(nodeLat, nodeLon, graph.latitude(nextNode),
                    graph.longitude(nextNode));
            previousLat = nodeLat;
            previousLon = nodeLon;
            w = bestWay;
            index = bestIndex;
            direction = bestDirection;
        }
        if (total > pieceStart || pieces.isEmpty()) {
            pieces.add(piece(points, graph, w, direction, pieceStart, total));
        }
        return new Path(points, pieces, false);
    }

    /** no road map (or not on a known road): a straight line along the course */
    public static Path straight(double latitude, double longitude, double course, double meters) {
        List<double[]> points = new ArrayList<>();
        int steps = 4;
        for (int i = 0; i <= steps; i++) {
            double d = meters * i / steps;
            double[] p = RoadGraph.move(latitude, longitude, course, d);
            points.add(new double[] {p[0], p[1], d});
        }
        double[] mid = RoadGraph.move(latitude, longitude, course, meters / 2);
        return new Path(points, List.of(new Piece(-1, 0, 0, 0, meters, mid[0], mid[1])), true);
    }
}
