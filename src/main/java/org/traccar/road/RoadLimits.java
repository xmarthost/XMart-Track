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
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Supplier;
import java.util.regex.Pattern;
import java.util.regex.PatternSyntaxException;

/**
 * The speed limit at a position (plan 2A): our own speed table first (best matching RoadLimitRule for the road the
 * vehicle is on), then the road's OpenStreetMap maxspeed, then the admin's default by road type, else none.
 */
public final class RoadLimits {

    /** kmh = 0: unknown. motorway: M-2 style road (NHMP wording). road: the road's name for "once per road" */
    public record Limit(int kmh, boolean motorway, String road, String source) {
    }

    private static final Pattern MOTORWAY_REF = Pattern.compile("(?i).*\\bM-?\\d+.*");

    private final Supplier<List<RoadLimitRule>> rules;
    private final Supplier<RoadSettings> settings;
    private final RoadCities cities;
    private final Map<String, Pattern> patterns = new ConcurrentHashMap<>();

    public RoadLimits(Supplier<List<RoadLimitRule>> rules, Supplier<RoadSettings> settings, RoadCities cities) {
        this.rules = rules;
        this.settings = settings;
        this.cities = cities != null ? cities : RoadCities.empty();
    }

    public static boolean motorway(RoadGraph.Way way) {
        if (way == null) {
            return false;
        }
        String highway = way.highway() != null ? way.highway() : "";
        return highway.equals("motorway") || way.ref() != null && MOTORWAY_REF.matcher(way.ref()).matches();
    }

    private static String base(String highway) {
        return highway != null && highway.endsWith("_link") ? highway.substring(0, highway.length() - 5) : highway;
    }

    private static String normalRef(String ref) {
        return ref.replaceAll("[\\s-]", "").toUpperCase(Locale.ROOT);
    }

    private Pattern pattern(String regex) {
        return patterns.computeIfAbsent(regex, r -> {
            try {
                return Pattern.compile(r, Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);
            } catch (PatternSyntaxException e) {
                return Pattern.compile(Pattern.quote(r), Pattern.CASE_INSENSITIVE);
            }
        });
    }

    private boolean nameMatches(List<String> names, RoadGraph.Way way) {
        for (String regex : names) {
            if (regex == null || regex.isBlank()) {
                continue;
            }
            Pattern p = pattern(regex);
            if (way.name() != null && p.matcher(way.name()).find()
                    || way.nameEn() != null && p.matcher(way.nameEn()).find()) {
                return true;
            }
        }
        return false;
    }

    private static boolean refMatches(List<String> refs, RoadGraph.Way way) {
        if (way.ref() == null || way.ref().isBlank()) {
            return false;
        }
        for (String own : way.ref().split("[;,/]")) {
            String normal = normalRef(own);
            for (String ref : refs) {
                if (ref != null && !ref.isBlank() && normalRef(ref).equals(normal)) {
                    return true;
                }
            }
        }
        return false;
    }

    /** 0 no match, else how specific the match is: 3 name / ref, 2 road type, 1 city / box only */
    int match(RoadLimitRule rule, RoadGraph.Way way, String city, double lat, double lon) {
        boolean hasNames = rule.getNames() != null && !rule.getNames().isEmpty();
        boolean hasRefs = rule.getRefs() != null && !rule.getRefs().isEmpty();
        boolean hasHighways = rule.getHighways() != null && !rule.getHighways().isEmpty();
        int level = 1;
        if (hasNames || hasRefs) {
            if (way == null || !(hasNames && nameMatches(rule.getNames(), way)
                    || hasRefs && refMatches(rule.getRefs(), way))) {
                return 0;
            }
            level = 3;
        }
        if (hasHighways) {
            if (way == null || way.highway() == null || rule.getHighways().stream().noneMatch(
                    h -> h.equalsIgnoreCase(way.highway()) || h.equalsIgnoreCase(base(way.highway())))) {
                return 0;
            }
            level = Math.max(level, 2);
        }
        if (rule.getCity() != null && !rule.getCity().isBlank() && !rule.getCity().equalsIgnoreCase(city)) {
            return 0;
        }
        double[] box = rule.getBox();
        if (box != null && box.length == 4 && (lat < box[0] || lat > box[1] || lon < box[2] || lon > box[3])) {
            return 0;
        }
        return level;
    }

    /** the limit for the road the vehicle is on (way may be null without a road map) */
    public Limit at(RoadGraph.Way way, double lat, double lon, boolean heavy) {
        boolean motorway = motorway(way);
        String road = way != null ? (way.label().isEmpty() ? "way" + way.id() : way.label()) : "";
        RoadCities.City city = cities.at(lat, lon);
        String cityName = city != null ? city.name() : null;
        RoadLimitRule best = null;
        int bestLevel = 0;
        int bestValue = 0;
        List<RoadLimitRule> table = rules.get();
        if (table != null) {
            for (RoadLimitRule rule : table) {
                int value = heavy && rule.getHeavy() > 0 ? rule.getHeavy() : rule.getCar();
                if (value <= 0) {
                    continue;
                }
                int level = match(rule, way, cityName, lat, lon);
                if (level == 0) {
                    continue;
                }
                boolean better = best == null || rule.getPriority() > best.getPriority()
                        || rule.getPriority() == best.getPriority()
                        && (level > bestLevel || level == bestLevel && value < bestValue);
                if (better) {
                    best = rule;
                    bestLevel = level;
                    bestValue = value;
                }
            }
        }
        if (best != null) {
            return new Limit(bestValue, motorway, road, "table");
        }
        if (way != null && way.maxspeed() > 0) {
            return new Limit(way.maxspeed(), motorway, road, "osm");
        }
        RoadSettings s = settings.get();
        if (way != null && s != null && s.getDefaults() != null) {
            int[] values = s.getDefaults().get(way.highway());
            if (values == null) {
                values = s.getDefaults().get(base(way.highway()));
            }
            if (values != null && values.length > 0) {
                int value = heavy && values.length > 1 && values[1] > 0 ? values[1] : values[0];
                if (value > 0) {
                    return new Limit(value, motorway, road, "default");
                }
            }
        }
        return new Limit(0, motorway, road, "none");
    }
}
