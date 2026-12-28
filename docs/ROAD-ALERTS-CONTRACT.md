# Road alerts: build contract (shared by every part)

Plan: `docs/PLAN-AI-VOICE-ROAD-ALERTS.md` (phases 1-3 are built together in one release). This file fixes the names
and formats every part uses, so server, app, web and data can be built at the same time.

## Owner decisions (2026-12-27)
- Speed limits: where sources differ use the **lower** number: Lahore Ring Road cars 100 / heavy 80, Canal Road 60 / 40.
- All features on by default; each account can switch each off.
- Islamabad / Rawalpindi cameras come later (same CSV format, new file `road/cameras-islamabad.csv`); code must just
  load every `road/cameras-*.csv`.

## Feature keys (`org.traccar.road.RoadFeature`)
Driver features:
`camera, cameraSpeed, roadLimit, motorway, police, rush, route, usualTrip, seatBelt, newCity, school, breaker, toll,
railway, danger, fog, closure, longDrive, harsh`
Owner features (normal voice vehicle choice): `night, maintenance, documents, dailySummary`

## Account settings (user attributes, saved by the app with the normal user update)
| attribute | value | default |
|---|---|---|
| `xm.road.off` | comma list of feature keys switched off | "" (all on) |
| `xm.road.camera` | `smart` / `every` / `off` | `smart` |
| `xm.road.first` | camera alerts per trip before going quiet, 1-5 | `3` |
| `xm.road.lead` | warning seconds before a camera: 30 / 45 / 60 | `45` |
| `xm.road.quiet` | quiet hours "22-06" for owner features, "" = none | "" |

Server-wide (admin): `media/road/settings.json` (`RoadSettings`), served by the API below.

## Firebase voice message (data only, like the existing voice alerts)
Same fields as today (`xmDeviceId, xmUserId, xmSpeakUr, xmSpeakHi, xmSpeakEn, xmSpeakLang, xmSpeakVoice, xmSpeakUrl`)
plus:
- `xmKind`: `road` (driver feature) or `owner`
- `xmRoadType`: the feature key
- `xmMapsUrl`: optional `https://www.google.com/maps/dir/?api=1&destination=LAT,LON&travelmode=driving`
- `xmTitle`: short title for a visible notification (only sent with `xmMapsUrl`)

Phone rule (Android `XmVoiceMessagingService.kt`):
- Every voice alert, road and owner too (v2.42.0): the `voice-cars.json` rule (Voice Alerts -> My vehicles).
- Server side (v2.43.0): road / owner pushes go only to tokens listed in user attribute `xm.road.tokens` (apps that register with `road: true`); an older app (e.g. Play Store before its update) gets none.
- With `xmMapsUrl`: also show a notification with a button "Google Maps" that opens the link.

## REST API `/api/xmart/road` (`XmartRoadResource`, server-API part)
All JSON. "admin" = `permissionsService.checkAdmin`.
| method | path | who | body / result |
|---|---|---|---|
| GET | `/points?bbox=S,N,W,E&type=camera` | any user | `[RoadPoint]` active points (type optional, bbox optional) |
| POST | `/points` | admin | `RoadPoint` (no id) -> saved point; `source=admin`, active at once |
| PUT | `/points/{id}` | admin | `RoadPoint` -> saved (move / edit / important / active) |
| DELETE | `/points/{id}` | admin | switch off (active=false) |
| POST | `/points/{id}/photo` | admin | body `image/jpeg` -> 204; served at GET `/photo/{id}` |
| GET | `/photo/{id}` | any user | image/jpeg |
| POST | `/reports` | any user | `{type: police / camera / danger / jam, latitude, longitude, heading, note}` -> `RoadPoint`. police: live 3 h for everyone at once; camera / danger: pending, admin reviews |
| GET | `/reports` | admin | pending reports `[RoadPoint]` (+ field count of reports at the same spot) |
| POST | `/reports/{id}/approve` , `/reports/{id}/reject` | admin | 204 |
| GET | `/limits` | any user | `[RoadLimitRule]` |
| PUT | `/limits` | admin | `[RoadLimitRule]` whole table -> saved, logged |
| GET | `/settings` | admin | `RoadSettings` with `trafficKey` replaced by `""` and extra `hasTrafficKey: true/false` |
| PUT | `/settings` | admin | `RoadSettings`; empty / missing `trafficKey` keeps the old key |
| POST | `/broadcasts` | admin | `RoadPoint` type closure / fog / danger with `radius`, `message`, `expires` |
| GET | `/broadcasts` | admin | active broadcasts |
| DELETE | `/broadcasts/{id}` | admin | 204 |
| POST | `/import` | admin | `text/csv` camera CSV (format below) + query `city=Lahore` -> new data version `{version, count}` |
| GET | `/versions` | admin | `[{version, date, count, active}]` |
| POST | `/versions/{n}/activate` | admin | 204 (go back / forward) |
| POST | `/position` | user with access to the device | `{deviceId, latitude, longitude, speed (km/h), course, accuracy, time (ms)}` driver mode (not used by the app since v2.42.2) |
| POST | `/test` | any user | `{deviceId, type}` -> speaks a sample road alert of that feature to the caller's phones |
| GET | `/stats` | admin | `{cameras, points, reports, broadcasts, version, trafficCallsThisMonth}` |

## Bundled data (`src/main/resources/road/`, data part)
- `cameras-lahore.csv` (later `cameras-islamabad.csv`...): `no,status,lat,lon,cameras_seen,photo_date,source,photo_id,photo_link`
  (same as `docs/research/lahore-safe-city-cameras.csv`; only `status == safe-city` rows are used... the loader keeps
  every row whose status is not `no` / `rejected`).
- `points.json`: `[RoadPoint]` from OpenStreetMap (ids `osm-n<id>` / `osm-w<id>`): breaker (`traffic_calming` bumps /
  humps / tables), school, hospital, toll (`barrier=toll_booth`), railway (`railway=level_crossing`), slow (M-2 toll
  lanes 30 etc.), danger (none from OSM yet). Area: Lahore, Islamabad, Rawalpindi and the M-2 corridor.
- `roads.json.gz`: road graph `{ "nodes": [[lat, lon], ...], "ways": [{ "id": osmId, "n": name, "e": "name:en",
  "r": ref, "h": highway, "o": oneway (1, 0, -1), "ms": osm maxspeed km/h or 0, "nd": [nodeIndex, ...] }] }`,
  highway motorway..tertiary (+ _link). Shared node index = junction.
- `cities.json`: `[{ "name": "Lahore", "ur": "لاہور", "polygon": [[lat, lon], ...] }]` for Lahore, Islamabad,
  Rawalpindi (simplified boundaries).
- v2.44.0 camera files: also karachi, gujranwala, gujrat, sheikhupura, sialkot, faisalabad, rahim-yar-khan, sahiwal,
  sargodha (docs/research/PAKISTAN-CITIES-CAMERAS.md). Unsure rows and Karachi BRT CCTV are not loaded.
- `speed-limits.json`: `[RoadLimitRule]` = table 2A with the owner's lower numbers + defaults by city.

## Voice text style
Polite Urdu (Urdu script) for `ur`, the same in Devanagari for `hi` (as `XmartVoice` does), simple English for `en`.
Numbers as figures (the voices read them). Safety tone: belt, speed, slow down; never "how to escape the challan".
