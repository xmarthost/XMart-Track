# Road alert data (bundled in `src/main/resources/road/`)

Map data © OpenStreetMap contributors, ODbL (https://www.openstreetmap.org/copyright).
Camera photos: Mapillary (CC BY-SA) / KartaView, see `docs/research/LAHORE-SAFE-CITY-CAMERAS.md`.

`build_road_data.py` downloads OpenStreetMap data from Overpass (kumi.systems / overpass-api.de, retried on 504/429,
cached as JSON) and writes the files described in `docs/ROAD-ALERTS-CONTRACT.md` ("Bundled data"):

| File | What |
|---|---|
| `roads.json.gz` | road graph: motorway..tertiary (+ `_link`) in Lahore (31.25-31.75 N, 73.95-74.60 E), Islamabad + Rawalpindi (33.45-33.80 N, 72.80-73.30 E) and all of M-2 (ref `M-2`/`M2`) with its links. Shared node index = junction. `o` 1/0/-1 (motorways one-way unless `oneway=no`), `ms` = OSM maxspeed km/h (mph converted) or 0 |
| `points.json` | `[RoadPoint]`: breaker, school, hospital, toll, railway in the same areas + within 300 m of M-2 (ways -> centre). Toll booths: one point per plaza (OSM has a node per lane, merged within 100 m). `slow` 30 at every M-2 toll plaza (`osm-n<id>-slow`, note says main road or exit ramp) and a Salt Range descent note point (`osm-n<id>-salt-range`, limit 0) |
| `cities.json` | boundaries: Lahore District (rel 16117666), Islamabad Capital Territory (rel 358002), Rawalpindi = City Tehsil (21187806) + Cantonment Tehsil (8295062) minus Islamabad; simplified to <= 300 points |
| `speed-limits.json` | `[RoadLimitRule]` = table 2A of `docs/PLAN-AI-VOICE-ROAD-ALERTS.md` with the lower numbers + city defaults. `names` are case-insensitive regexes searched (find, not full match) in `name` and `name:en`; `refs` exact OSM ref values; `box` = [south, north, west, east]; higher `priority` wins (Bhara Kahu box 100 > M-2 60 > named roads 50 > Lahore Bypass `M-2 (L)` 40 > city defaults 20 > other motorways 10). Motorway slip roads (`motorway_link`) without a ref match no rule on purpose: they keep OSM maxspeed / the road-type default |
| `cameras-lahore.csv` | copy of `docs/research/lahore-safe-city-cameras.csv` |
| `cameras-motorway.csv` | Mapillary CCTV near M-2 (same CSV format, status `safe_city` like the Lahore file). Only the Islamabad-end one (33.581486, 72.87718): the Lahore-end one (31.533928, 74.26122) is already row 85 of `cameras-lahore.csv` |

## Re-run

```sh
cd /tmp/somewhere            # downloads go to ./osm-cache
python3 -m venv venv && venv/bin/pip install shapely
venv/bin/python -I /path/to/repo/docs/research/road-data/build_road_data.py /path/to/repo/src/main/resources/road
#   --refresh       download again (otherwise the cache is used)
#   --simplify 5    Douglas-Peucker tolerance in metres for non-junction nodes (auto 5 m if the gz is > 6 MB)
```

The script prints how many roads each speed rule matches (and their names), so check that output after a refresh:
new OSM names may need a regex change. When the owner confirms a limit (Ring Road, Canal Road), change it in
`speed_rules()` and re-run, or edit it on the web (admin edits go to `media/road/speed-limits.json`).
