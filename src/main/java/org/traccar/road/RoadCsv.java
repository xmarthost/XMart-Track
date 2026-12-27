/*
 * Copyright 2026 XMart Track
 *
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

import java.io.BufferedReader;
import java.io.IOException;
import java.io.Reader;
import java.io.StringReader;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Camera CSV (docs/ROAD-ALERTS-CONTRACT.md): {@code no,status,lat,lon,cameras_seen,photo_date,source,photo_id,
 * photo_link}. Rows whose status is "no" or "rejected" are left out; ids are "&lt;city3&gt;-&lt;no&gt;" (lhr-12).
 */
public final class RoadCsv {

    private static final Map<String, String> CODES = Map.of(
            "lahore", "lhr",
            "islamabad", "isb",
            "rawalpindi", "rwp",
            "karachi", "khi",
            "faisalabad", "fsd",
            "multan", "mux",
            "gujranwala", "grw",
            "peshawar", "pew",
            "motorway", "mwy");

    private static final String[] DEFAULT_HEADER = {
        "no", "status", "lat", "lon", "cameras_seen", "photo_date", "source", "photo_id", "photo_link"};

    private RoadCsv() {
    }

    /** "Lahore" -> "lhr"; unknown cities: first three letters */
    public static String cityCode(String city) {
        String clean = city == null ? "" : city.trim().toLowerCase(Locale.ROOT).replaceAll("[^a-z]", "");
        String code = CODES.get(clean);
        if (code != null) {
            return code;
        }
        if (clean.isEmpty()) {
            return "cam";
        }
        return clean.length() <= 3 ? clean : clean.substring(0, 3);
    }

    /** "cameras-lahore.csv" -> "Lahore", "cameras-dera-ghazi-khan.csv" -> "Dera Ghazi Khan" */
    public static String cityFromFileName(String fileName) {
        String name = fileName;
        int slash = name.lastIndexOf('/');
        if (slash >= 0) {
            name = name.substring(slash + 1);
        }
        if (name.startsWith("cameras-")) {
            name = name.substring("cameras-".length());
        }
        if (name.endsWith(".csv")) {
            name = name.substring(0, name.length() - 4);
        }
        StringBuilder result = new StringBuilder();
        for (String word : name.split("[-_ ]+")) {
            if (!word.isEmpty()) {
                if (!result.isEmpty()) {
                    result.append(' ');
                }
                result.append(Character.toUpperCase(word.charAt(0))).append(word.substring(1).toLowerCase(Locale.ROOT));
            }
        }
        return result.toString();
    }

    public static List<RoadPoint> parseCameras(String text, String city) throws IOException {
        return parseCameras(new StringReader(text), city);
    }

    public static List<RoadPoint> parseCameras(Reader input, String city) throws IOException {
        List<RoadPoint> result = new ArrayList<>();
        String code = cityCode(city);
        Map<String, Integer> columns = null;
        BufferedReader reader = new BufferedReader(input);
        String line;
        int row = 0;
        while ((line = reader.readLine()) != null) {
            if (line.startsWith("\uFEFF")) {
                line = line.substring(1);
            }
            if (line.isBlank() || line.startsWith("#")) {
                continue;
            }
            List<String> values = split(line);
            if (columns == null) {
                columns = new HashMap<>();
                boolean header = values.stream().anyMatch(v -> v.trim().equalsIgnoreCase("lat"));
                String[] names = header ? values.toArray(new String[0]) : DEFAULT_HEADER;
                for (int i = 0; i < names.length; i++) {
                    columns.put(names[i].trim().toLowerCase(Locale.ROOT), i);
                }
                if (header) {
                    continue;
                }
            }
            row += 1;
            RoadPoint point = toPoint(values, columns, code, city, row);
            if (point != null) {
                result.add(point);
            }
        }
        return result;
    }

    private static RoadPoint toPoint(
            List<String> values, Map<String, Integer> columns, String code, String city, int row) {
        String status = get(values, columns, "status");
        if (status.equalsIgnoreCase("no") || status.equalsIgnoreCase("rejected")) {
            return null;
        }
        double lat;
        double lon;
        try {
            lat = Double.parseDouble(get(values, columns, "lat"));
            lon = Double.parseDouble(get(values, columns, "lon"));
        } catch (NumberFormatException e) {
            return null;
        }
        if (Double.isNaN(lat) || Double.isNaN(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180
                || lat == 0 && lon == 0) {
            return null;
        }
        String no = get(values, columns, "no").replaceAll("[^A-Za-z0-9]", "");
        if (no.isEmpty()) {
            no = String.valueOf(row);
        }
        RoadPoint point = new RoadPoint();
        point.setId(code + "-" + no);
        point.setType(RoadPoint.CAMERA);
        point.setLatitude(lat);
        point.setLongitude(lon);
        point.setCity(city);
        String source = get(values, columns, "source");
        point.setSource(source.isEmpty() ? null : source);
        String link = get(values, columns, "photo_link");
        point.setPhoto(link.isEmpty() ? null : link);
        String kind = get(values, columns, "kind");
        point.setKind(kind.isEmpty() ? null : kind);
        String limit = get(values, columns, "limit");
        if (!limit.isEmpty()) {
            try {
                point.setLimit(Integer.parseInt(limit));
            } catch (NumberFormatException ignored) {
                // no limit
            }
        }
        String date = get(values, columns, "photo_date");
        String seen = get(values, columns, "cameras_seen");
        StringBuilder note = new StringBuilder();
        if (!seen.isEmpty()) {
            note.append("cameras seen ").append(seen);
        }
        if (!date.isEmpty()) {
            note.append(note.isEmpty() ? "" : ", ").append("photo ").append(date);
        }
        point.setNote(note.isEmpty() ? null : note.toString());
        return point;
    }

    private static String get(List<String> values, Map<String, Integer> columns, String name) {
        Integer index = columns.get(name);
        if (index == null || index >= values.size()) {
            return "";
        }
        return values.get(index).trim();
    }

    /** one CSV line, with "quoted, values" and "" inside quotes */
    static List<String> split(String line) {
        List<String> result = new ArrayList<>();
        StringBuilder current = new StringBuilder();
        boolean quoted = false;
        for (int i = 0; i < line.length(); i++) {
            char c = line.charAt(i);
            if (quoted) {
                if (c == '"') {
                    if (i + 1 < line.length() && line.charAt(i + 1) == '"') {
                        current.append('"');
                        i += 1;
                    } else {
                        quoted = false;
                    }
                } else {
                    current.append(c);
                }
            } else if (c == '"') {
                quoted = true;
            } else if (c == ',') {
                result.add(current.toString());
                current.setLength(0);
            } else {
                current.append(c);
            }
        }
        result.add(current.toString());
        return result;
    }

}
