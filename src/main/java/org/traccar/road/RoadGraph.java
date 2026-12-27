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

import com.fasterxml.jackson.core.JsonFactory;
import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.core.JsonToken;

import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.PriorityQueue;
import java.util.Set;

/**
 * The OpenStreetMap road map (road/roads.json.gz): nodes and ways, a grid of about 250 m cells for finding the road a
 * vehicle is on (snapping), and a fastest-route search (A*) for the "other route" suggestion. Shared node = junction.
 */
public final class RoadGraph {

    static final double EARTH = 6_371_000;
    static final double CELL_LAT = 0.0025;
    static final double CELL_LON = 0.0028;

    /** one OSM way: name, name:en, ref, highway, oneway (1 forward, -1 backward, 0 both), maxspeed (0 = none) */
    public record Way(long id, String name, String nameEn, String ref, String highway, int oneway, int maxspeed,
            int[] nodes) {

        /** the name people use: name, else name:en, else ref, else "" */
        public String label() {
            if (name != null && !name.isBlank()) {
                return name;
            }
            if (nameEn != null && !nameEn.isBlank()) {
                return nameEn;
            }
            return ref != null ? ref : "";
        }

        public boolean link() {
            return highway != null && highway.endsWith("_link");
        }
    }

    /** where a position lies on the map: way index, segment, along offset inside the way, travel direction */
    public record Snap(int way, int segment, double fraction, double along, int direction, double distance,
            double latitude, double longitude, double bearing) {
    }

    /** one step of a route: the way, its direction, from node to node */
    public record Edge(int way, int direction, int from, int to, double meters) {
    }

    public record Route(List<Edge> edges, double startMeters, double seconds) {

        public double meters() {
            double result = startMeters;
            for (Edge edge : edges) {
                result += edge.meters();
            }
            return result;
        }
    }

    /** travel time of a piece of way in seconds */
    public interface EdgeCost {
        double seconds(int way, int direction, double meters);
    }

    private final double[] lat;
    private final double[] lon;
    private final Way[] ways;
    private final double[][] cumulative;
    private final int[] nodeStart;
    private final int[] nodeWay;
    private final int[] nodeIndex;
    private final Map<Long, long[]> grid = new HashMap<>();

    public RoadGraph(double[] lat, double[] lon, List<Way> wayList) {
        this.lat = lat;
        this.lon = lon;
        this.ways = wayList.stream()
                .filter(way -> way.nodes() != null && way.nodes().length >= 2
                        && Arrays.stream(way.nodes()).allMatch(n -> n >= 0 && n < lat.length))
                .toArray(Way[]::new);
        cumulative = new double[ways.length][];
        int[] counts = new int[lat.length + 1];
        for (int w = 0; w < ways.length; w++) {
            int[] nodes = ways[w].nodes();
            double[] along = new double[nodes.length];
            for (int i = 1; i < nodes.length; i++) {
                along[i] = along[i - 1] + distance(lat[nodes[i - 1]], lon[nodes[i - 1]], lat[nodes[i]], lon[nodes[i]]);
            }
            cumulative[w] = along;
            for (int node : nodes) {
                counts[node + 1]++;
            }
        }
        nodeStart = new int[lat.length + 1];
        for (int i = 0; i < lat.length; i++) {
            nodeStart[i + 1] = nodeStart[i] + counts[i + 1];
        }
        nodeWay = new int[nodeStart[lat.length]];
        nodeIndex = new int[nodeStart[lat.length]];
        int[] fill = Arrays.copyOf(nodeStart, lat.length);
        Map<Long, List<Long>> cells = new HashMap<>();
        for (int w = 0; w < ways.length; w++) {
            int[] nodes = ways[w].nodes();
            for (int i = 0; i < nodes.length; i++) {
                int slot = fill[nodes[i]]++;
                nodeWay[slot] = w;
                nodeIndex[slot] = i;
                if (i + 1 < nodes.length) {
                    addSegment(cells, w, i, nodes[i], nodes[i + 1]);
                }
            }
        }
        cells.forEach((key, list) -> grid.put(key, list.stream().mapToLong(Long::longValue).toArray()));
    }

    private void addSegment(Map<Long, List<Long>> cells, int w, int i, int a, int b) {
        double length = distance(lat[a], lon[a], lat[b], lon[b]);
        int steps = Math.max(1, (int) Math.ceil(length / 100));
        Set<Long> keys = new HashSet<>();
        for (int s = 0; s <= steps; s++) {
            double f = (double) s / steps;
            keys.add(cell(lat[a] + (lat[b] - lat[a]) * f, lon[a] + (lon[b] - lon[a]) * f));
        }
        long ref = ((long) w << 24) | i;
        for (long key : keys) {
            cells.computeIfAbsent(key, k -> new ArrayList<>()).add(ref);
        }
    }

    // ---------- geometry helpers (shared by the road classes) ----------

    static long cell(double latitude, double longitude) {
        return cell((int) Math.floor(latitude / CELL_LAT), (int) Math.floor(longitude / CELL_LON));
    }

    static long cell(int row, int column) {
        return ((long) row << 32) ^ (column & 0xffffffffL);
    }

    static int row(double latitude) {
        return (int) Math.floor(latitude / CELL_LAT);
    }

    static int column(double longitude) {
        return (int) Math.floor(longitude / CELL_LON);
    }

    public static double distance(double lat1, double lon1, double lat2, double lon2) {
        double dLat = Math.toRadians(lat2 - lat1);
        double dLon = Math.toRadians(lon2 - lon1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(Math.toRadians(lat1))
                * Math.cos(Math.toRadians(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
        return 2 * EARTH * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }

    /** compass bearing 0-360 from the first point to the second */
    public static double bearing(double lat1, double lon1, double lat2, double lon2) {
        double phi1 = Math.toRadians(lat1);
        double phi2 = Math.toRadians(lat2);
        double dLon = Math.toRadians(lon2 - lon1);
        double y = Math.sin(dLon) * Math.cos(phi2);
        double x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLon);
        return (Math.toDegrees(Math.atan2(y, x)) + 360) % 360;
    }

    /** difference of two bearings, 0-180 */
    public static double angleDiff(double a, double b) {
        double d = Math.abs(a - b) % 360;
        return d > 180 ? 360 - d : d;
    }

    /** turn from bearing a to bearing b: negative = left, positive = right (-180..180) */
    public static double turn(double a, double b) {
        double d = (b - a + 540) % 360 - 180;
        return d == -180 ? 180 : d;
    }

    /** the point at this distance and bearing */
    public static double[] move(double latitude, double longitude, double bearing, double meters) {
        double delta = meters / EARTH;
        double theta = Math.toRadians(bearing);
        double phi1 = Math.toRadians(latitude);
        double lambda1 = Math.toRadians(longitude);
        double phi2 = Math.asin(Math.sin(phi1) * Math.cos(delta) + Math.cos(phi1) * Math.sin(delta) * Math.cos(theta));
        double lambda2 = lambda1 + Math.atan2(Math.sin(theta) * Math.sin(delta) * Math.cos(phi1),
                Math.cos(delta) - Math.sin(phi1) * Math.sin(phi2));
        return new double[] {Math.toDegrees(phi2), Math.toDegrees(lambda2)};
    }

    /**
     * Point p against segment a-b (local flat projection, fine for short pieces):
     * {t (0..1 inside, may be outside), distance from p to the closest point of the segment, segment length}.
     */
    static double[] project(double pLat, double pLon, double aLat, double aLon, double bLat, double bLon) {
        double k = Math.PI / 180 * EARTH;
        double cos = Math.cos(Math.toRadians(aLat));
        double bx = (bLon - aLon) * cos * k;
        double by = (bLat - aLat) * k;
        double px = (pLon - aLon) * cos * k;
        double py = (pLat - aLat) * k;
        double length2 = bx * bx + by * by;
        double t = length2 > 0 ? (px * bx + py * by) / length2 : 0;
        double tc = Math.max(0, Math.min(1, t));
        double dx = px - bx * tc;
        double dy = py - by * tc;
        return new double[] {t, Math.sqrt(dx * dx + dy * dy), Math.sqrt(length2)};
    }

    // ---------- access ----------

    public int wayCount() {
        return ways.length;
    }

    public int nodeCount() {
        return lat.length;
    }

    public Way way(int index) {
        return ways[index];
    }

    public double latitude(int node) {
        return lat[node];
    }

    public double longitude(int node) {
        return lon[node];
    }

    /** along offset (m) of the node at this index of the way */
    public double along(int way, int index) {
        return cumulative[way][index];
    }

    public double length(int way) {
        double[] along = cumulative[way];
        return along[along.length - 1];
    }

    /** the ways at a node: {way index, index of the node in the way} pairs */
    int[][] waysAt(int node) {
        int count = nodeStart[node + 1] - nodeStart[node];
        int[][] result = new int[count][];
        for (int k = 0; k < count; k++) {
            result[k] = new int[] {nodeWay[nodeStart[node] + k], nodeIndex[nodeStart[node] + k]};
        }
        return result;
    }

    boolean junction(int node) {
        return nodeStart[node + 1] - nodeStart[node] > 1;
    }

    /** bearing of segment i of the way in the given direction */
    public double segmentBearing(int way, int segment, int direction) {
        int[] nodes = ways[way].nodes();
        int a = nodes[segment];
        int b = nodes[segment + 1];
        return direction >= 0 ? bearing(lat[a], lon[a], lat[b], lon[b]) : bearing(lat[b], lon[b], lat[a], lon[a]);
    }

    // ---------- snapping ----------

    /**
     * The road the vehicle is on: nearest way piece within maxDistance whose travel direction (oneway respected)
     * fits the course; preferWay (the way of the last position) wins small ties (flyover above / road below).
     */
    public Snap snap(double latitude, double longitude, double course, boolean courseValid, int preferWay,
            double maxDistance) {
        int row = row(latitude);
        int column = column(longitude);
        Snap best = null;
        double bestScore = Double.MAX_VALUE;
        Set<Long> seen = new HashSet<>();
        for (int r = row - 1; r <= row + 1; r++) {
            for (int c = column - 1; c <= column + 1; c++) {
                long[] refs = grid.get(cell(r, c));
                if (refs == null) {
                    continue;
                }
                for (long ref : refs) {
                    if (!seen.add(ref)) {
                        continue;
                    }
                    int w = (int) (ref >>> 24);
                    int s = (int) (ref & 0xffffff);
                    Way way = ways[w];
                    int a = way.nodes()[s];
                    int b = way.nodes()[s + 1];
                    double[] p = project(latitude, longitude, lat[a], lon[a], lat[b], lon[b]);
                    if (p[2] <= 0 || p[1] > maxDistance) {
                        continue;
                    }
                    double forward = bearing(lat[a], lon[a], lat[b], lon[b]);
                    int direction;
                    if (way.oneway() == 1) {
                        direction = 1;
                    } else if (way.oneway() == -1) {
                        direction = -1;
                    } else {
                        direction = courseValid && angleDiff(course, forward) > 90 ? -1 : 1;
                    }
                    double travel = direction > 0 ? forward : (forward + 180) % 360;
                    double diff = courseValid ? angleDiff(course, travel) : 0;
                    if (courseValid && diff > 75) {
                        continue;
                    }
                    double score = p[1] + diff * 0.4 - (w == preferWay ? 8 : 0);
                    if (score < bestScore) {
                        bestScore = score;
                        double t = Math.max(0, Math.min(1, p[0]));
                        best = new Snap(w, s, t, cumulative[w][s] + t * p[2], direction, p[1],
                                lat[a] + (lat[b] - lat[a]) * t, lon[a] + (lon[b] - lon[a]) * t, travel);
                    }
                }
            }
        }
        return best;
    }

    /** nearest node within maxDistance (destination of a route), -1 when none */
    public int nearestNode(double latitude, double longitude, double maxDistance) {
        int rings = (int) Math.ceil(maxDistance / 250);
        int row = row(latitude);
        int column = column(longitude);
        int best = -1;
        double bestDistance = maxDistance;
        for (int ring = 0; ring <= rings; ring++) {
            for (int r = row - ring; r <= row + ring; r++) {
                for (int c = column - ring; c <= column + ring; c++) {
                    if (Math.abs(r - row) != ring && Math.abs(c - column) != ring) {
                        continue;
                    }
                    long[] refs = grid.get(cell(r, c));
                    if (refs == null) {
                        continue;
                    }
                    for (long ref : refs) {
                        int[] nodes = ways[(int) (ref >>> 24)].nodes();
                        int s = (int) (ref & 0xffffff);
                        for (int node : new int[] {nodes[s], nodes[s + 1]}) {
                            double d = distance(latitude, longitude, lat[node], lon[node]);
                            if (d < bestDistance) {
                                bestDistance = d;
                                best = node;
                            }
                        }
                    }
                }
            }
            if (best >= 0 && ring >= 1) {
                break;
            }
        }
        return best;
    }

    // ---------- routing ----------

    /**
     * Fastest route (A*) from the snapped spot (in its travel direction) to the node nearest the destination.
     * maxNodes bounds the work; null when no route was found.
     */
    public Route route(Snap start, double destLat, double destLon, EdgeCost cost, int maxNodes) {
        int target = nearestNode(destLat, destLon, 2000);
        if (start == null || target < 0) {
            return null;
        }
        int[] nodes = ways[start.way()].nodes();
        int first = start.direction() > 0 ? nodes[start.segment() + 1] : nodes[start.segment()];
        double startMeters = start.direction() > 0
                ? cumulative[start.way()][start.segment() + 1] - start.along()
                : start.along() - cumulative[start.way()][start.segment()];
        double startCost = cost.seconds(start.way(), start.direction(), startMeters);
        Map<Integer, double[]> best = new HashMap<>(); // node -> {cost, previous node, way, direction, meters}
        best.put(first, new double[] {startCost, -1, -1, 0, 0});
        PriorityQueue<double[]> queue = new PriorityQueue<>((x, y) -> Double.compare(x[0], y[0]));
        queue.add(new double[] {startCost + heuristic(first, target), first, startCost});
        Set<Integer> done = new HashSet<>();
        while (!queue.isEmpty() && done.size() < maxNodes) {
            double[] item = queue.poll();
            int node = (int) item[1];
            if (!done.add(node)) {
                continue;
            }
            if (node == target) {
                break;
            }
            double g = best.get(node)[0];
            for (int k = nodeStart[node]; k < nodeStart[node + 1]; k++) {
                int w = nodeWay[k];
                int i = nodeIndex[k];
                Way way = ways[w];
                for (int direction = -1; direction <= 1; direction += 2) {
                    int j = i + direction;
                    if (j < 0 || j >= way.nodes().length
                            || direction > 0 && way.oneway() == -1 || direction < 0 && way.oneway() == 1) {
                        continue;
                    }
                    int next = way.nodes()[j];
                    double meters = Math.abs(cumulative[w][j] - cumulative[w][i]);
                    double candidate = g + cost.seconds(w, direction, meters);
                    double[] known = best.get(next);
                    if (known == null || candidate < known[0]) {
                        best.put(next, new double[] {candidate, node, w, direction, meters});
                        queue.add(new double[] {candidate + heuristic(next, target), next, candidate});
                    }
                }
            }
        }
        if (!done.contains(target)) {
            return null;
        }
        List<Edge> edges = new ArrayList<>();
        int node = target;
        while (node != first) {
            double[] step = best.get(node);
            int previous = (int) step[1];
            edges.add(new Edge((int) step[2], (int) step[3], previous, node, step[4]));
            node = previous;
        }
        Collections.reverse(edges);
        return new Route(edges, startMeters, best.get(target)[0]);
    }

    private double heuristic(int node, int target) {
        return distance(lat[node], lon[node], lat[target], lon[target]) / (130 / 3.6);
    }

    /** total time of a route with another cost (e.g. the normal route with today's traffic) */
    public double seconds(Snap start, Route route, EdgeCost cost) {
        double result = cost.seconds(start.way(), start.direction(), route.startMeters());
        for (Edge edge : route.edges()) {
            result += cost.seconds(edge.way(), edge.direction(), edge.meters());
        }
        return result;
    }

    public double edgeBearing(Edge edge) {
        return bearing(lat[edge.from()], lon[edge.from()], lat[edge.to()], lon[edge.to()]);
    }

    // ---------- loading ----------

    /** reads roads.json(.gz content already unzipped): {"nodes": [[lat, lon], ...], "ways": [{...}, ...]} */
    public static RoadGraph load(InputStream input) throws IOException {
        double[] lats = new double[1 << 16];
        double[] lons = new double[1 << 16];
        int count = 0;
        List<Way> ways = new ArrayList<>();
        try (JsonParser parser = new JsonFactory().createParser(input)) {
            if (parser.nextToken() != JsonToken.START_OBJECT) {
                throw new IOException("roads: object expected");
            }
            while (parser.nextToken() == JsonToken.FIELD_NAME) {
                String field = parser.currentName();
                JsonToken token = parser.nextToken();
                if ("nodes".equals(field) && token == JsonToken.START_ARRAY) {
                    while (parser.nextToken() == JsonToken.START_ARRAY) {
                        parser.nextToken();
                        double a = parser.getValueAsDouble();
                        parser.nextToken();
                        double b = parser.getValueAsDouble();
                        while (parser.nextToken() != JsonToken.END_ARRAY) {
                            parser.skipChildren();
                        }
                        if (count == lats.length) {
                            lats = Arrays.copyOf(lats, count * 2);
                            lons = Arrays.copyOf(lons, count * 2);
                        }
                        lats[count] = a;
                        lons[count] = b;
                        count++;
                    }
                } else if ("ways".equals(field) && token == JsonToken.START_ARRAY) {
                    while (parser.nextToken() == JsonToken.START_OBJECT) {
                        ways.add(readWay(parser));
                    }
                } else {
                    parser.skipChildren();
                }
            }
        }
        return new RoadGraph(Arrays.copyOf(lats, count), Arrays.copyOf(lons, count), ways);
    }

    private static Way readWay(JsonParser parser) throws IOException {
        long id = 0;
        String name = null;
        String nameEn = null;
        String ref = null;
        String highway = null;
        int oneway = 0;
        int maxspeed = 0;
        int[] nodes = new int[0];
        while (parser.nextToken() == JsonToken.FIELD_NAME) {
            String field = parser.currentName();
            JsonToken token = parser.nextToken();
            if (token == JsonToken.VALUE_NULL) {
                continue;
            }
            switch (field) {
                case "id" -> id = parser.getValueAsLong();
                case "n" -> name = parser.getValueAsString();
                case "e" -> nameEn = parser.getValueAsString();
                case "r" -> ref = parser.getValueAsString();
                case "h" -> highway = parser.getValueAsString();
                case "o" -> oneway = parser.getValueAsInt();
                case "ms" -> maxspeed = (int) Math.round(parser.getValueAsDouble());
                case "nd" -> {
                    if (token == JsonToken.START_ARRAY) {
                        int[] list = new int[16];
                        int size = 0;
                        while (parser.nextToken() != JsonToken.END_ARRAY) {
                            if (size == list.length) {
                                list = Arrays.copyOf(list, size * 2);
                            }
                            list[size++] = parser.getValueAsInt();
                        }
                        nodes = Arrays.copyOf(list, size);
                    } else {
                        parser.skipChildren();
                    }
                }
                default -> parser.skipChildren();
            }
        }
        return new Way(id, name, nameEn, ref, highway, oneway, maxspeed, nodes);
    }
}
