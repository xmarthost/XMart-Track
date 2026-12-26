# Plan: AI voice road alerts for Pakistan (draft, 2026-12-26)

Nothing built yet. This is the plan the owner asked for; build starts only when the owner says so.

## 1. Features

| # | Feature | What the voice says (example) | Data source |
|---|---------|-------------------------------|-------------|
| 1 | Safe City camera ahead (30-40 s before) | "Aage Safe City camera hai. Seat belt laga lein, speed 60 se kam rakhein." | Own camera map (admin + reports), OSM `highway=speed_camera` |
| 2 | Road speed limit + over the limit | "Is sarak par had 70 hai, aap 84 par hain." | Admin zones, OSM `maxspeed`, default by road type |
| 3 | Traffic jam ahead + delay + other route | "Aage Canal Road par rush hai, 20 minute zyada lagenge. Mall Road behtar hai." | Own fleet speeds (free), TomTom / HERE / Google traffic (paid) |
| 4 | Usual trip check at start | "Office ke raste par aaj 15 minute zyada lagenge." | Learned trips + traffic API |
| 5 | Speed breaker / school / hospital zone | "Aage school zone hai, ahista chalayein." | Own map, OSM |
| 6 | Toll plaza ahead (motorway) | "2 km baad toll plaza hai, M-Tag lane rakhein." | OSM `barrier=toll_booth`, own map |
| 7 | Railway crossing ahead | "Aage railway phatak hai." | OSM `railway=level_crossing` |
| 8 | Dangerous turn / accident spot | "Aage khatarnak mor hai." | Own map (admin), later NHMP / news |
| 9 | Fog / weather on motorway | "Motorway par dhund hai, fog lights on karein." | Weather API (visibility) |
| 10 | Road closure broadcast (admin) | "Faizabad par rasta band hai, doosra rasta lein." | Admin draws an area + message on the map |
| 11 | Long driving, take a break | "Aap 2 ghante se chala rahe hain, 10 minute aaram karein." | Own trips |
| 12 | Harsh braking / sudden speed-up | "Achanak brake laga, aaram se chalayein." | Tracker data |
| 13 | Night / odd-hour movement (owner) | "Gaari raat 2 baje chal rahi hai." | Own data |
| 14 | Maintenance due | "Oil change 500 km mein hai." | Odometer |
| 15 | Daily summary | "Aaj gaari 54 km chali, sab se zyada speed 92." | Own reports |
| 16 | Token tax / fitness / insurance date | "Token tax 10 din mein khatam." | Dates entered per vehicle |

Messages keep a safety tone (belt, speed, slow down), not "how to escape the challan".

## 2. How it works

- Server (new module `XmartRoadAlerts`) checks every moving position: heading, speed, look-ahead distance =
  speed x 35 s (+ GPS / delivery delay). Points of interest within that stretch and within +/-30 degrees of the
  heading trigger the voice once (cooldown per vehicle + point, e.g. 10 min).
- Points are kept in a new table (type, lat/lon, direction, speed limit, active, source) and in memory as a grid
  index, so checks are fast for all vehicles.
- Voice goes through the same path as today (NotificationManager -> NotificatorFirebase.speak), with new kinds;
  the per-phone vehicle choice (v2.40.0) and on/off switches apply.
- Accuracy: 30-40 s warning needs the tracker to report every ~10 s while moving. Changing the tracker interval
  is a tracker setting: only with the owner's OK (CLAUDE.md rule). With 30 s reports the warning can come late.
- Driver mode (phase 3): the driver's phone uses its own GPS while the app is open, so warnings are on time and
  reach the person who drives (today the voice goes to the account's phones, who may not be in the car).

## 3. Settings (Voice Alerts screen)

- Admin: "Smart road alerts" card: each feature on / off for all accounts, warning time (20 / 30 / 45 s),
  default speed limits by road type, traffic provider and its key (server-side only, never returned).
- Admin map (web): add / move / remove cameras, breakers, zones, closures; accept customer reports.
- Customer / each phone: same features as switches (on by default where the admin turned them on), quiet hours.
- App: "Report camera here" button (one tap, admin approves).

## 4. Data sources and costs

- Free: own camera / zone map, OpenStreetMap data (Pakistan coverage of speed limits and cameras is thin, so own
  map + reports matter most), own fleet speeds for traffic, open weather APIs.
- Paid (per request, check current price first): TomTom / HERE traffic and speed limits (free daily quota),
  Google Routes (traffic-aware times, alternate routes). Calls only for moving vehicles on known trips, cached.
- No official public Safe City camera list exists that we may use; do not copy other apps' camera data.

## 5. Phases

1. Phase 1: point table + admin map + look-ahead engine; cameras, breakers, school zones, toll plazas;
   road speed limit by admin zones and road type; long-driving break; settings; tests with recorded trips.
2. Phase 2: OSM import, "report camera" in the app, fleet traffic, usual-trip check, daily summary,
   maintenance / document dates, closures broadcast.
3. Phase 3: paid traffic + alternate route (Google Maps link), driver mode with phone GPS, weather / fog.
