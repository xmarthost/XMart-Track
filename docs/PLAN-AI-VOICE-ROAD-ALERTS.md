# Plan: smart voice road alerts (v2, 2026-12-27)

Complete plan for the owner. **Built in v2.41.0** (all three phases together, owner's go-ahead 2026-12-27; speed table uses the lower numbers). Islamabad / Rawalpindi cameras follow in the next update.
Covers Lahore, Islamabad and Rawalpindi first; other cities are added later with the same tools.
Every alert lives on the existing **Voice Alerts** screen, is **on by default**, and each person can switch it off.

## 1. Camera data (what we have and how it stays fresh)

| City | Places | Source | Status |
|---|---|---|---|
| Lahore | 183 | Mapillary 112 + KartaView 71, every one checked by the owner | done (`docs/research/lahore-safe-city-cameras.csv`) |
| Islamabad + Rawalpindi | coming | same tools, run by a second Claude account (`docs/research/TASK-ISLAMABAD-CAMERAS.md`) | waiting for its report |
| Other cities | later | same tools (`docs/research/camera-finder/`) | later |

- All cities use one CSV format: `no,status,lat,lon,cameras_seen,photo_date,source,photo_id,photo_link`.
- **Updates every 2 weeks or monthly:** run the camera-finder again (new street photos), add the admin's own
  "camera here" points (section 4) and approved user reports; the owner checks only the new places on a review page;
  the server loads the new list as a new **data version** (old version kept, one click back).
- Later sources to try: SCDB licence, official request to PSCA / ICT Safe City, photos from our own dashcam trackers.
- Every camera point stores: id, lat/lon, city, kind (gantry / pole / dome), facing direction if known (else both),
  speed limit (if known), source, photo link, added date, active yes/no.

## 2. Smart camera alerts (no headache on long trips)

### 2.1 When the alert comes (30-45 s before the camera)
- Trackers send a position about every 10 s while moving; the server works out the time to the next camera:
  `time = distance along the road / current speed`.
- The alert is sent at the **last report that is still 30 s or more before the camera**, so with 10 s reports it
  reaches the phone **about 35-45 s before** (phone delivery adds 1-3 s).
  Rule: send now if `time <= 45 s + report gap`, never if `time < 20 s` (too late, it would only confuse).
- The server learns each vehicle's real report gap from its last positions. If a tracker reports only every 30-60 s,
  the warning starts earlier (up to 60-90 s) instead of coming late. (Changing a tracker's interval is a tracker setting:
  only with the owner's OK, CLAUDE.md rule.)
- Only cameras **ahead and on the same road direction** count: within +/-35 degrees of the heading and within 40 m
  of the road line; cameras on a flyover above / road below are told apart by the road the car is on.
- Cameras closer than 300 m to each other are one **camera spot** (one alert, not three).

### 2.2 How many alerts (the "budget" per trip)
A trip starts with ignition on (or moving again after 10+ minutes stopped).
1. Camera spots **1 and 2**: normal alert - *"Aage Safe City camera hai, 40 second mein. Seat belt laga lein."*
2. Camera spot **3**: alert plus a note - *"Aage camera hai. Is raaste mein cameras bohat hain; ab main sirf zaroori
   baatein bataunga, jaise speed zyada ho."*
3. After that **no ordinary camera alerts** for the rest of the trip. Exceptions that always speak:
   - **over the speed limit near a camera** (2.3) - always, every camera;
   - **new city** (e.g. Lahore -> motorway -> Islamabad): the budget starts again with one line -
     *"Islamabad mein khush aamdeed. Yahan Safe City cameras hain, speed ka khayal rakhein."*;
   - a camera spot after **30+ minutes** without any camera alert (new area, e.g. after the motorway);
   - a camera **marked important** by the admin (e.g. a red-light / e-challan camera at a big chowk).
4. A busy stretch is told **once as a summary** instead of each camera:
   *"Agle 6 kilometre mein 8 cameras hain."* (counts the spots on the road ahead).
5. The same camera is not repeated within 15 minutes (traffic, U-turns, going round a block).
6. Seat belt is said only in the first alert of a trip, not every time.

Settings for this: **Camera alerts: Smart (default) / Every camera / Off**, and **first alerts per trip: 3** (1-5).

### 2.3 Speed near a camera (always told)
- If the vehicle is **over the limit** when it gets inside the warning window:
  *"Aage 40 second mein camera hai. Aap ki speed 78 hai, yahan had 60 hai. Over-speed ka challan ho sakta hai,
  baraye meherbani speed kam kar lein."*
- A short reminder at about 15 s if the speed is still over: *"Speed abhi bhi 75 hai, had 60."*
- Limit used: the official speed table in section 2A (admin-editable), then OSM `maxspeed`, then default by road type.
- Tolerance (default +5 km/h, admin setting) so small GPS errors don't trigger it.

### 2.4 Example: Bahria Town -> Mall Road (about 25 km, about 15 camera spots)
1. Start: *"Safar shuru. Seat belt laga lein."* (once)
2. Canal / Thokar camera 1: *"Aage Safe City camera hai, 40 second mein."*
3. Camera 2: same short line.
4. Camera 3: alert + *"ab sirf zaroori baatein bataunga."*
5. Jail Road stretch: silence, except one summary *"Agle 5 km mein 7 cameras hain"* only if the trip is new to the car.
6. Car at 74 where the limit is 60, camera ahead: speed warning (2.3) - always.
7. Rush ahead on the usual road: traffic alert (section 3) 3-4 minutes before.
Result: about **5-6 voice messages instead of 15+**.

## 2A. Speed limits - one official table, checked (2026-12-27)

Accuracy rule: the server uses **our own speed table** (below, editable by the admin) first; OpenStreetMap `maxspeed`
only where the table has nothing; a default by road type last. OSM alone is not trusted: e.g. it says 120 on
Srinagar Highway, but the Islamabad notification says 80.

| Road | Cars / LTV | Heavy / HTV | Source | Status |
|---|---|---|---|---|
| **M-2 motorway** (Lahore-Islamabad) | 120 | 110 | NHMP, restored 21-22 June 2026 after the fuel-saving cut (100 / 90, March-June 2026) | confirmed by several news reports |
| M-2 near Lahore end (Thokar-Ravi) | 100 | - | OSM | to confirm |
| M-2 toll plaza lanes | 30 | 30 | OSM | to confirm |
| M-2 Salt Range (Kallar Kahar - Balkasar descent) | lower limit, heavy vehicles very slow | | signboards | **to collect** (admin enters from the boards) |
| **Lahore Ring Road** | 100 (OSM; news says 100, 110 or 120) | 80-100 (sources differ) | OSM + news; minimum 80 | **to confirm** with Ring Road Authority / owner |
| Lahore Canal Road | 70 (2018 PSCA) - news says 60 since 2025 | 50 | PSCA 2018 / PakWheels 2025 | **to confirm**: start with 60 (the lower) |
| Lahore Mall, Jail Rd, Ferozepur Rd, Main Blvd | 60 | 40 | PSCA 2018 | likely still valid |
| Lahore other city roads | 60 | 40 | Punjab 60 km/h rule (motorcycles 2025, now for city roads) | default |
| Motorcycles (all Punjab) | 60 | - | Punjab govt, Jan 2025 | confirmed |
| **Islamabad** Kashmir (Srinagar) Hwy, Islamabad Expressway, Murree Rd | 80 | 65 | ICT notification Dec 2023 | confirmed by news |
| Islamabad Jinnah, Constitution, Faisal, 7th, 9th Ave, Park Rd, Khayaban-e-Iqbal | 70 | 65 | ICT 2022 / 2023 | confirmed by news |
| Islamabad IJP Road, Lehtrar Road | 60 | 60 | ICT 2022 | confirmed by news |
| Murree Rd at Bhara Kahu (built-up) | 30 | 30 | ICT Dec 2023 | confirmed by news |
| Rawalpindi city roads | 60 (default) | 40 | Punjab rule | default, to confirm |

- Every row has a **checked date**; the admin can change any limit on the web, and each change is logged.
- The table is checked again with each camera data update (every 2 weeks / month): news of a new limit -> admin
  updates the row -> the voice uses it at once.
- Where sources differ, the voice uses the **lower** number until confirmed (safer for the driver).

## 2B. Lahore - Islamabad motorway (M-2)

What we found (2026-12-27):
- **Fixed cameras on M-2: none in any open data.** OpenStreetMap has no speed camera on M-2; Mapillary's AI found only
  2 CCTV near M-2 (one at each end, at interchanges). Pakistan in OSM has only 2 speed cameras outside Gujranwala
  (Gujranwala city has 14).
- NHMP checks speed with **mobile speed guns / cameras whose place changes daily**, and NHMP does not publish
  the places. So nobody can know "a police check is 2 minutes ahead" from official data.

What we do instead (honest and still useful):
1. **Speed alert on the motorway, always:** if the car is over 120 (cars) / 110 (heavy) for more than 15 s:
   *"Motorway par had 120 hai, aap 134 par hain. Motorway police kahin bhi speed check kar sakti hai,
   challan se bachne ke liye speed kam kar lein."* Repeated at most every 3 minutes while still over.
2. **Fixed slow points 2 minutes before:** toll plazas (30), the Salt Range descent, interchanges with lower
   limits: *"2 minute baad toll plaza hai, speed 30 tak kam karein."* (from our table / OSM toll booths).
3. **"Police check here" button (our own users, like a live report):** an admin, dealer or driver who sees an NHMP
   speed check presses one button; the point is shared for **3 hours** with every XMart vehicle on that road and
   direction, which then hears 2 minutes before: *"Aage takriban 3 km par motorway police ki speed check bataayi gayi
   hai (40 minute pehle). Had 120 hai."* After 3 hours it disappears; repeated reports at the same spot over weeks
   make it a **"frequent check spot"** that is told every time (still only as a reminder to keep the limit).
4. **More data later:** run the camera-finder on KartaView / Mapillary photos along the M-2 corridor (same tools),
   and our own dashcam trackers on M-2 (photos of the gantries / camera poles).
5. Fog season (Nov-Jan): motorway closures / fog warnings from NHMP news and weather (feature 14).

## 3. Rush / traffic ahead and other route (3-4 minutes before)
- **Which road is ahead:** without a destination, the server follows the road the car is on, in its direction, for the
  next 3-4 minutes of driving (2-5 km), using the OpenStreetMap road map. For **usual trips** (home -> office, learned
  from past trips at the same time and day) it uses the whole usual route.
- **Is it jammed:** traffic speed on those road pieces.
  - Free: our own fleet (other XMart vehicles' speeds in the last 10 minutes). With few users this covers only some roads.
  - Paid (better): TomTom Traffic Flow or Google Routes (traffic-aware). Called only for moving vehicles, at most once per
    2-3 minutes per vehicle, and road-piece results are shared between vehicles and kept 2-3 minutes (cost control,
    monthly cap in the admin settings).
- **Alert:** *"Aage 3 kilometre par Ferozepur Road par rush hai, takriban 12 minute zyada lagenge."*
- **Other route:** only if there is a turn **before** the jam and it saves 5+ minutes; said before that turn:
  *"Agle chowk se left le kar Jail Road jayein, takriban 8 minute bachenge."* plus a "open in Google Maps" button in
  the notification.
- Same jam is not repeated for 10 minutes; at most one route suggestion per jam.
- **Usual trip check at start:** *"Office ke raaste par aaj 15 minute zyada lagenge."*

## 4. Admin button: "Safe City camera here"
- In the app, **admin accounts only** (later dealers / trusted users), on the map screen: a big button
  **"Camera yahan hai"**.
- The admin stands under the camera (or drives past) and presses it: the **phone's own GPS** point is used (more exact
  than the tracker), plus the phone's direction (camera facing = the road direction; can be changed to "both").
- A small sheet: kind (pole / gantry / dome), speed limit (optional), photo (optional, phone camera), note. Save.
- The point is active at once for every XMart vehicle; it shows on the admin web map, can be moved / edited /
  switched off, and goes into the next data version.
- Later: customers get "Report camera" (one tap); reports wait on the admin's review list, 2+ reports at one spot are
  shown first.

## 5. All voice features (each one a switch on the Voice Alerts screen, on by default)

| # | Feature | Example voice | Data |
|---|---------|---------------|------|
| 1 | Safe City camera ahead (smart, section 2) | "Aage Safe City camera hai, 40 second mein." | camera list |
| 2 | Over speed near camera (always) | "Aap ki speed 78, had 60, challan ho sakta hai." | camera + limits |
| 3 | Road speed limit / over the limit (no camera) | "Is sarak par had 70 hai, aap 84 par hain." | speed table 2A, OSM |
| 3b | Motorway over speed + police check reports (2B) | "Aage 3 km par police speed check bataayi gayi hai." | speed table, user reports |
| 4 | Rush ahead + delay | "Aage rush hai, 12 minute zyada." | fleet / traffic API |
| 5 | Other route before the jam | "Agle chowk se left, 8 minute bachenge." | traffic API + road map |
| 6 | Usual trip check at start | "Aaj office ke raaste 15 minute zyada." | learned trips |
| 7 | Seat belt at trip start | "Seat belt laga lein." | trip start |
| 8 | New city / Safe City area | "Islamabad mein khush aamdeed..." | city areas |
| 9 | School / hospital zone (school hours) | "Aage school hai, ahista chalayein." | OSM + admin |
| 10 | Speed breaker | "Aage speed breaker hai." | OSM `traffic_calming` + admin |
| 11 | Toll plaza | "2 km baad toll plaza, M-Tag lane rakhein." | OSM toll booths |
| 12 | Railway crossing | "Aage railway phatak hai." | OSM level crossings |
| 13 | Dangerous turn / accident spot | "Aage khatarnak mor hai." | admin map |
| 14 | Fog / weather on motorway | "Motorway par dhund hai, fog lights on karein." | weather API |
| 15 | Road closed / admin broadcast | "Faizabad par rasta band hai." | admin draws area + message |
| 16 | Long driving, take a break | "2 ghante ho gaye, 10 minute aaram karein." | trips |
| 17 | Harsh braking / sudden speed-up | "Achanak brake laga, aaram se." | tracker data |
| 18 | Night movement (owner) | "Gaari raat 2 baje chal rahi hai." | own data |
| 19 | Maintenance due | "Oil change 500 km mein." | odometer |
| 20 | Token tax / fitness / insurance date | "Token tax 10 din mein khatam." | dates per vehicle |
| 21 | Daily summary | "Aaj gaari 54 km chali, sab se zyada speed 92." | reports |

Tone: safety (belt, speed, slow down), not "how to escape the challan".
**Priority when two alerts meet:** over speed at camera > road closed > rush / other route > camera > others;
at most one voice message every 15 s, lower ones wait or are dropped.

## 6. Where the voice plays
- Today: the phones of the account (and the per-phone vehicle choice from v2.40.0). The car owner may not be in the car,
  so road alerts are **only for the phone(s) chosen as "in this car"** (new switch per phone + vehicle: "I drive this
  car"), so an owner at home does not hear 50 camera alerts.
- **Driver mode** (later phase): while the app is open in the car, the phone's own GPS (every 1-2 s) is used, so
  timing is exact even if the tracker is slow.
- Online AI Urdu voice (already built) or the phone's own voice.

## 7. Settings (inside the existing Voice Alerts screen)
- New card **"Road alerts"** with every feature in section 5 as a switch, all on by default; "Camera alerts: Smart /
  Every camera / Off"; "first alerts per trip" (3); "warning time" (30 / 45 / 60 s); quiet hours.
- Admin card: the same switches for all accounts, default limits by road type, speed tolerance, traffic provider + key
  (server only, never sent back), monthly traffic cost cap, camera data version + "go back to previous version".
- Admin web: camera map (add / move / remove / important), review list for reports and new data, import CSV.

## 8. How it is built (server)
- New module `XmartRoadAlerts`: on each moving position -> find the vehicle's trip state (budget, last alerts) ->
  look up points ahead in an in-memory grid (fast for every vehicle) -> decide with the rules above -> send through the
  existing voice path (NotificationManager -> NotificatorFirebase / XmartVoice, new kinds).
- New tables: road points (cameras, breakers, zones, closures) with data version; camera reports; trip alert state
  (in memory, short).
- Road map for "which road is ahead": OpenStreetMap roads for Punjab + Islamabad (Geofabrik extract, already reachable),
  loaded once, updated monthly.
- **Testing before release:** replay recorded real trips (e.g. Bahria Town -> Mall Road, Lahore -> Islamabad
  motorway) and count the messages, check every alert comes 30-45 s before the camera; unit tests for the budget,
  speed rule and new-city reset.

## 9. Phases

| Phase | What | Needs |
|---|---|---|
| 1 | Camera data (Lahore + Islamabad + Rawalpindi) in the server, smart camera alerts (2.1-2.3), official speed table (2A) + over speed near camera, motorway speed alert + toll / slow points + "police check here" button (2B), seat belt at start, new city line, admin "camera here" button, admin camera map, Road alerts switches, trip replay tests | Islamabad report, owner's speed table check |
| 2 | Road speed limits (OSM + defaults), breakers, school zones, toll plazas, railway crossings, "I drive this car" phone switch, long-drive break, daily summary, maintenance / document dates, user camera reports, data update every 2 weeks / month | - |
| 3 | Rush ahead + other route (fleet speeds first, then TomTom / Google with cost cap), usual trip check, road closures broadcast, fog / weather, driver mode with phone GPS | traffic API key (owner) |

Each phase is a new app + server version (VERSION, docs/VERSIONS.md); store upload only when the owner says so.

## 10. Questions for the owner (before phase 1)
1. Trackers: most report every 10 s while moving? (alerts adapt anyway; no tracker setting is changed by us.)
2. Speed table 2A: please confirm the rows marked "to confirm" (Lahore Ring Road cars 100 / 110 / 120?,
   Canal Road 60 or 70?, Salt Range limits from the boards), or say "use the lower number for now".
3. Traffic data for phase 3: start free (own fleet), then TomTom or Google with a monthly cap of how much?

---

## Appendix A. Research (2026-12-26)

- No official public list of Safe City camera points exists (PSCA Punjab, Islamabad ICT, Sindh). Only news
  and unofficial "e-challan" sites name roads / junctions, and they conflict.
- Coverage is very dense: Lahore ~8,000+ cameras (unofficial), Faisalabad ~1,430, e-challan in 24 Punjab
  districts, PSCA adding ~10,000 cameras in 98 tehsils (Sept 2026), Islamabad 2,000+, Karachi 100+ e-challan
  cameras. So in these cities the main roads are camera roads almost everywhere.
- Google Maps: no API gives camera points; copying / scraping Google or other apps' data breaks their terms and
  can get the app removed from the stores. Not used.
- Legal sources: SCDB.info (licensed worldwide camera database, Pakistan listed, quality to be tested),
  OpenStreetMap (`highway=speed_camera`, `maxspeed`, toll booths, level crossings, ODbL licence with
  attribution; Pakistan count still to be checked), official request to PSCA / ICT / Sindh Safe City
  (Right to Information request or partnership), named junctions from news geocoded as "Safe City zones".
- Speed limits: motorway 120 cars / 110 heavy (100/90 during the 2026 fuel-saving period, status disputed:
  admin setting), national highways 100 (80 during the cut), city roads 40-80 by road type. Per road: OSM
  `maxspeed` where present, else default by road type (OSM road types are well mapped in Pakistan).
- Traffic: Google Maps has live traffic in Pakistan (Routes API, paid, traffic-aware); TomTom traffic
  coverage for Pakistan not confirmed.


### A.2 OpenStreetMap counts for Pakistan (Overpass, 2026-12-26)

- `highway=speed_camera`: 14 in all Pakistan, 0 in Lahore. `type=enforcement`: 2.
- `man_made=surveillance`: 358 in Pakistan; 22 in Lahore (around 31.579,74.307 incl. ALPR plate cameras, and
  31.51-31.53 / 74.32-74.34); none in Bahria Town or Jubilee Town.
- Main roads (motorway / trunk / primary) with `maxspeed`: 11,459 of 21,668 ways (~53%). Good for speed limits.
- Toll booths 719, railway level crossings 3,937, speed breakers / traffic calming 104.
- Kite Maps (GPL-3.0) gets cameras from the same Overpass plus Waze's live map read like a browser (unofficial,
  not allowed by Waze's terms). Not used: XMart is a store app; GPL code would also force our app to GPL.

### A.3 Speed camera data sites checked (2026-12-26)

| Site | Pakistan | Cost / licence | Note |
|------|----------|----------------|------|
| SCDB.info | listed (count unknown) | EUR 9.95 / 12 months personal; app use needs a licence | best candidate, test the CSV |
| speedcams.world | 14 cameras | free, ODbL | copy of OpenStreetMap |
| mapatlas.eu speed camera map | not shown | free, CC BY 4.0 | built on driver reports / OSM |
| iGO TEAM (igotrucknavigation) | none | Telegram files, Europe / UK / Turkey only | iGO devices only |
| Lufop.net | none (Europe) | free files | Europe |
| PocketGPSWorld | not confirmed | paid | UK first |
| Radarbot, Blitzer.de / POIbase | in-app only | own apps, no data licence | not usable |
| HERE Safety Cameras | Pakistan not confirmed | paid enterprise | ask HERE sales |

### A.4 Speed limit and motorway sources (2026-12-27)
- Lahore Ring Road: [Wikipedia](https://en.wikipedia.org/wiki/Lahore_Ring_Road), [AARoads](https://wiki.aaroads.com/wiki/Lahore_Ring_Road),
  [PakWheels 60 km/h fact check](https://www.pakwheels.com/blog/lahore-60-kmh-speed-limit-fact-check/), [Dastak](https://dastak.com.pk/ring-road-lahore/),
  [Ring Road Authority challan rates (2012)](https://lrra.punjab.gov.pk/traffic_challan_rates).
- Lahore city (PSCA 2018 limits): [Tribune](https://tribune.com.pk/story/1853326/speed-limit-lane-violations-included-e-challaning),
  [Dawn](https://www.dawn.com/news/1447321), [The News](https://www.thenews.com.pk/print/397426-e-challan-for-speeding-lane-violation).
- Motorway 120 / 110 restored June 2026: [Dawn](https://dawn.com/news/2009907/normal-speed-limits-reinstated-on-motorways-highways),
  [Dunya (March cut)](https://dunyanews.tv/en/Pakistan/940203-motorway-police-begin-fines-for-new-speed-limits-on-m2-|-dunya-news),
  [trek.pk M-2](https://trek.pk/tours/m-2-islamabad-lahore-motorway).
- Islamabad: [Daily Pakistan Dec 2023](https://en.dailypakistan.com.pk/24-Dec-2023/islamabad-administration-introduces-new-speed-limits),
  [ProPakistani Dec 2023](https://propakistani.pk/2023/12/21/islamabad-suddenly-changes-road-speed-limits-across-the-city/amp/),
  [ProPakistani Nov 2022](https://propakistani.pk/2022/11/16/islamabad-police-shares-new-speed-limits-for-major-roads/),
  [The Nation Nov 2022](https://www.nation.com.pk/19-Nov-2022/police-impose-new-speed-limits-for-various-highways-and-roads-in-capital).
- OpenStreetMap (Overpass, 2026-12-27): M-2 maxspeed 120 on 316 pieces, 100 near Lahore, 30 at toll plazas; Lahore Ring
  Road mostly 100 (some 80); Islamabad Expressway 100; Srinagar Highway 120 (conflicts with the ICT 80); no speed
  camera on M-2. Mapillary CCTV within 60 m of M-2: 2 (33.5815, 72.8772 and 31.5339, 74.2612).
