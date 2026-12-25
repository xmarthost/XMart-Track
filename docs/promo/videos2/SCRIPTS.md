# XMart Track — 10 promo videos: research and scripts (round 2)

Owner's feedback on round 1: too short (30 s), some showed the OLD logo, not enough detail, not exciting at
the start, all five felt alike. Round 2: **50–60 s each, the real logo early in every video, a different
opening and angle for each, a proper script and shot list like a film crew would write**, some English and
some Roman Urdu (natural spoken lines, never word-by-word translations; no Urdu script), the same music style kept, more of the app shown like in the first reel
(`docs/promo/XMart-Track-Reel.mp4`).

## Language rule (owner, round 2)

No Urdu script and no word-by-word translations (e.g. never "zinda location" for "live location").
Roman Urdu lines must sound like normal Pakistani speech and keep common English words: live, location,
alert, engine, app, update, report, km, speed. Good: "Live location, har second update", "Gaari kahan
hai? Ab har waqt pata hai". Bad: "Zinda location, har second".

## 1. Research notes (what the scripts are built on)

**What works in short promo videos**
- The first 2–3 s decide if people keep watching: start with movement, a question or a problem. Do not
  start with a slow logo on a plain background ([CapCut](https://www.capcut.com/create/short-form-video-hooks),
  [Biteable](https://biteable.com/blog/best-practices-short-social-video/)). Our openings are therefore
  scenes: space, a theft, a sleepy driver, a rewinding clock. **The real logo comes right after the hook**,
  as a "title card" (between 4 s and 10 s).
- Most people watch with the sound off, so large captions carry the story
  ([Zeely](https://zeely.ai/blog/mastering-video-ad-best-practices/)).
- On 9:16 the top ~10 % and bottom ~15 % are covered by the platform's buttons
  ([Tiger Pistol](https://tigerpistol.com/vertical-video-ad-best-practices/)).
- Script structure used by explainer studios: hook → problem → agitate → solution → 2–3 key features shown
  solving a job (not a tour of menus) → proof → one clear call to action
  ([Boords](https://boords.com/video-script-template/explainer),
  [Fliki](https://fliki.ai/blog/how-to-create-a-saas-explainer-video),
  [Twine](https://www.twine.net/blog/product-demo-video-production/)).
  Written as a two-column script: what we see / what we read and hear.

**Pakistan facts used in captions (only these, worded as in the sources)**
- Karachi, 2025: **1,859 cars stolen and 309 snatched** (CPLC data, as reported by
  [Pakistan Observer](https://pakobserver.net/?p=784944) / ProPakistani). Caption form: "1,859 cars stolen in
  Karachi in 2025 (CPLC)".
- Lahore–Multan motorway (M-3): NHMP data puts **43 % of accidents on drivers dozing off**
  ([ProPakistani](https://propakistani.pk/2024/09/18/motorway-police-introduces-unique-way-to-stop-accidents-on-m5/)).
  Caption form: "On the M-3, 43 % of accidents: driver fell asleep (NHMP data)".
- Tracker sellers in Pakistan all lead with engine cut-off and a free app
  ([PakWheels listings](https://www.pakwheels.com/accessories-spare-parts/4g-gps-car-tracker-engine-off-free-app-no-monthly-fee-pta-approved-11597919));
  thieves learned to cut obvious tracker wires ([Express Tribune](https://tribune.com.pk/story/135689/false-sense-of-security-tracking-nothing))
  → we show "Power cut alert" and "Tow / vibration alert" as the answer.
- Fleet savings claims are vendor numbers, so **no % claims for fuel**; we show idle time, overspeed and
  reports instead.

**XMart Track features to show (all real, see `docs/PROJECT.md`)**
Live map with smooth moving cars and a live trail; status colours (Moving green, Static blue, Idle orange,
Offline red); list with speed, "idle since", today's km; follow mode; satellite map; vehicle icons for car,
bike, truck, bus, excavator, boat, many colours. Playback: calendar first with **km under every date**, route
coloured by speed, parking "P" pins with duration, up to 16x, speed graph, trip list. Alerts by app push,
SMS and WhatsApp (Pakistan time): ignition on/off, overspeed, geofence enter/exit, moving while ACC is off,
power cut, vibration / tow, online/offline. Commands: engine cut-off / resume with a confirm dialog, waiting
dialog and the reply ("Engine stopped"), Command Logs, upload interval. Geofences with a city search and
**automatic engine cut-off after leaving** (only when speed ≤ 20 km/h, for safety). AI dash cam (H20P):
2 cameras live HD (road + driver), AI alarms with the photo inside the notification: driver tired /
sleeping, yawning, phone, smoking, not looking at the road, not in seat, seat belt, sunglasses blocking the
eyes; road: collision warning, leaving the lane, too close, pedestrian, obstacle, faster than the road sign;
recordings and photos from the memory card. Reports: trips, stops, summary, PDF / Excel. Fleet dashboard,
Objects list with subscription expiry, TV Mode for the office. Dealers: own portal, add a customer and copy
the login in one tap, add a tracker with ready SMS setup commands, see all customers' vehicles with one
switch, enter a customer's account from the top button, SMS / WhatsApp alerts on/off per dealer, renewals.
Family: one vehicle, many phones (share the login), login with phone number. Web dashboard + Android +
iPhone app. Website **xmarttrack.site**.

## 2. The ten videos at a glance

| # | Title | Angle / who it is for | Format | Length | Language | Opening (first 5 s) |
|---|-------|----------------------|--------|--------|----------|---------------------|
| 1 | From Space to Your Street | Brand anthem, everybody | 9:16 | 60 s | English | Camera close behind a GPS satellite pulls back → Earth |
| 2 | Aik Raat (One Night) | Car owner, theft story | 9:16 | 60 s | Roman Urdu | Earth at night, zoom into Karachi, 2:40 AM |
| 3 | The 3 Seconds That Matter | AI dash cam, transport companies | 16:9 | 60 s | English | Highway at night, driver's eyes close, screen goes black |
| 4 | Fleet Owner Ka Din | Fleet owner's day 7 AM → 11 PM | 16:9 | 60 s | Roman Urdu + English | Sunrise time-lapse, clock racing to 7:00 |
| 5 | Apna Tracking Business | Dealers / installers | 16:9 | 58 s | Roman Urdu | Earth → Pakistan, cities light up one by one |
| 6 | Rewind Your Day | Playback feature | 9:16 | 52 s | English | Clock hands spin backwards, "What did your car do yesterday?" |
| 7 | Every Buzz Means Something | Alerts (app / SMS / WhatsApp) | 9:16 | 55 s | English | Phone buzzing to the beat, notifications raining |
| 8 | Journey of a Signal | How it works (tech explainer) | 16:9 | 60 s | English | Inside a GPS satellite: a signal pulse leaves and falls to Earth |
| 9 | Fikr Khatam | Family safety | 9:16 | 56 s | Roman Urdu | Dawn over Lahore, a daughter's car leaves for university |
| 10 | Har Gaari, Aik App | Every vehicle type (bike → excavator) | 9:16 | 52 s | Roman Urdu | Fast morph: bike → car → truck → bus → excavator → boat |

Every video: the real logo (`shared/assets/logo-full.png`, orange X with "XMart Track") appears as a title
card between ~4 s and ~10 s (via `KIT.logo`) and again on the end card (`KIT.endCard`). Never use
`docs/promo/source/logo.png` (old green X).

---

## Video 1 — "From Space to Your Street" (brand anthem)

- **Goal:** one video that says what XMart Track is and makes people feel it is big, modern and Pakistani.
- **Viewer:** anyone scrolling Facebook / Instagram / TikTok in Pakistan. **Format:** 1080×1920, 60 s, English.
- **Tone:** epic → energetic. Music: calm space intro, riser, beat drops at 8.0 s.

| Time | What we see (camera) | On-screen text | Sound |
|------|----------------------|----------------|-------|
| 0.0–2.5 | Start very close behind a gold GPS satellite (big in frame), solar panels glinting; camera pulls back fast and the whole Earth appears (`KIT.earth` with `startFromSatellite:true`, dur 8) | "31 satellites. Watching over every road." | deep space pad, soft whoosh |
| 2.5–5.0 | Earth turns to Asia, Pakistan glows orange, signal beams from 5 satellites meet on Lahore, HUD counts satellites to 14 and "GPS LOCK ✓" | "One signal. One location. Every second." | pulses on each beam |
| 5.0–8.0 | Dive into Pakistan → Lahore, white flash | — | riser |
| 8.0–11.0 | **Logo reveal** (`KIT.logo`, tagline "Smart GPS Tracking", sub "Pakistan's own tracking platform") | as tagline | beat drop + hit |
| 11–17 | Flash into a phone (app) floating over a drawn Lahore map at dusk; many cars glide on roads; list rows slide up: "LEA-4521 Hilux • Moving 62 km/h", "Corolla 22 • Idle 12 min", "Civic 19 • Static" with green/orange/blue badges | "Live tracking — see every vehicle move" | clicks |
| 17–23 | Phone tilts; screen becomes Playback: calendar with km under dates (105, 87, 0…) → tap 23 → coloured route draws, P pins, 16x | "Rewind any day — km under every date" | whoosh |
| 23–29 | Lock screen: 3 alerts stack (Ignition on 08:05 AM, Overspeed 102 km/h, Geofence exit — Home) + a grey SMS bubble + a green chat bubble with the same alert | "Alerts on app, SMS and WhatsApp" | 3 dings |
| 29–35 | Car icon on map; "Engine Cut-off" button pressed, confirm dialog, "Reply: Engine stopped ✅"; car stops, status red | "Engine OFF from your phone" | power-down |
| 35–41 | Split: CH1 Road + CH2 Driver live tiles; then notification with driver photo "😴 Driver tired / sleeping" | "AI Dash Cam — live video + AI alarms" | alarm beep |
| 41–47 | Laptop (web dashboard) with fleet counts, and a TV in an office with TV Mode | "Web dashboard • Reports • TV Mode" | clicks |
| 47–52 | Dealer portal: customers list with counts, "Switched to Ahmed Traders" banner | "For owners, fleets and dealers" | — |
| 52–60 | End card (`KIT.endCard`, headline "From space to your street", sub "Track. Protect. Relax.") | xmarttrack.site • Android & iPhone app | logo hit at 52.3, fade |

---

## Video 2 — "Aik Raat" (theft story, Roman Urdu)

- **Goal:** emotional story: your car is stolen at night, XMart Track gets it back. **Viewer:** car owners,
  Karachi / Lahore. **Format:** 1080×1920, 60 s. **Captions in Roman Urdu**, written the way people speak (English words like live, alert, engine, app are fine);
  app UI text stays in English like the real app.
- **Tone:** thriller → relief. Music: `calm_until` 8, `breaks` [[12,24]] (tense, heartbeat), full beat from 24.

| Time | What we see | Caption (exact text) | Sound |
|------|-------------|---------------------------|-------|
| 0–6 | `KIT.earth` dur 6.5, city karachi, cityName "Karachi", satellites false, hud false — but tinted night (draw a dark blue overlay at 35 %) | "Karachi. Raat ke 2:40." | wind, low drone |
| 6.5–9.5 | `KIT.logo` tagline "XMart Track presents", sub "Aik raat ki kahani" | — | hit |
| 9.5–14 | Flat illustration: quiet street, house gate, parked white car, street lamp; dark figure (no face) walks in, opens the door | "Gaari ghar ke bahar khari thi…" | footsteps, heartbeat |
| 14–18 | Car lights on, it rolls away; on-screen stat card: "1,859 cars stolen in Karachi in 2025 — CPLC" | "Har saal hazaron gaariyan chori hoti hain" | heartbeat |
| 18–24 | Bedroom, dark; phone on the side table lights up: push "🚨 Vehicle moving while ACC is OFF — Civic 19 • 02:41 AM" then SMS bubble + green chat bubble | "Lekin is baar phone ne foran bata diya" | alarm, dings |
| 24–31 | App map (night theme): car moving away, teal trail, leaves dashed "Home" circle → "⚠️ Geofence exit — Home"; card "44 km/h • 1 s ago • Live" | "Gaari kahan ja rahi hai — sab live nazar aa raha hai" | beat starts |
| 31–39 | Thumb taps "Engine Cut-off" → dialog "Stop the engine of Civic 19?" → "Stop engine" → "Sending…" → "Reply: Engine stopped ✅"; car slows to 0, status "Static" | "Aik tap — engine band" | power-down |
| 39–45 | Police light (blue/red glow) arrives at the pin, map shows "Recovered 02:58 AM ✅" card; owner's relieved face (flat) | "17 minute mein gaari wapas" | relief chord |
| 45–52 | Feature row (4 cards): "Power cut alert", "Tow / vibration alert", "Geofence auto cut-off", "Command log" | "Chor taar kaate ya gaari uthaye — aap ko pata chal jayega" | ding per card |
| 52–60 | `KIT.endCard` headline "Apni gaari ko mehfooz banayein", cta "xmarttrack.site", small "Android & iPhone app" | — | end hit 52.3 |

Note: the 17-minute recovery is a story, not a claim — add a tiny line "Dramatised story" at the bottom of
the 39–45 s scene.

---

## Video 3 — "The 3 Seconds That Matter" (AI dash cam)

- **Goal:** sell the H20P AI dash cam + XMart Track to transport companies, buses, school vans.
- **Format:** 1920×1080, 60 s, English. **Tone:** serious, cinematic, then reassuring.
  Music: calm_until 9, breaks [[0,9]], full from 9.

| Time | What we see | On-screen text | Sound |
|------|-------------|----------------|-------|
| 0–4 | Driver's-eye view of a night motorway: lane dashes rushing, truck tail-lights ahead; dashboard speed "92 km/h"; image slowly blurs and darkens (eyelids closing — black bars from top and bottom) | "It takes 3 seconds." | low drone, heartbeat |
| 4–6 | Full black; text | "On the M-3, 43 % of accidents: the driver fell asleep. (NHMP data)" | silence then a sharp beep |
| 6–9 | Black bars snap open: a phone notification flies in: "😴 Driver tired / sleeping — LEA-4521 Hilux • 02:14" with the night-vision photo and green face box | "What if someone was watching?" | alarm |
| 9–12 | `KIT.logo` tagline "AI Dash Cam + GPS Tracking" | — | beat drop |
| 12–20 | Product shot (drawn dash cam on a windscreen, two lenses: road + driver; small labels "Road camera", "Driver camera", "4G", "GPS", "Memory card") rotating slightly | "Two cameras. One brain." | whoosh |
| 20–30 | 2×4 grid of driver alarms appears card by card (icon, name, small photo): Tired / sleeping, Yawning, Using phone, Smoking, Not looking at road, Not in seat, Seat belt, Sunglasses block the eyes | "Driver camera watches the driver" | ding per card |
| 30–37 | Road scene with AI boxes: car ahead box "Too close 0.8 s", lane lines turning red "Leaving the lane", pedestrian box "Pedestrian ahead", road sign "60" with "Faster than the road sign" | "Road camera watches the road" | beeps |
| 37–45 | App Video screen on a laptop + phone: CH1 Road and CH2 Driver live tiles, "HD 720p", KB/s ticking, buttons Recordings / Photos | "Live HD video from anywhere" | clicks |
| 45–51 | Alarm list in the app: rows with photo thumbnails; tap one → full-screen photo | "Every alarm saved with its photo" | — |
| 51–60 | `KIT.endCard` headline "Safer drivers. Safer roads.", sub "XMart Track + H20P AI Dash Cam" | xmarttrack.site • Android & iPhone app | end hit 51.3 |

---

## Video 4 — "Fleet Owner Ka Din" (a day in the life)

- **Goal:** show a fleet owner's whole day managed from one app. **Viewer:** owners of 5–200 vehicles
  (pickups, trucks, delivery bikes). **Format:** 1920×1080, 60 s. **Language:** Roman Urdu headline + English
  sub-line on each caption. **Device:** the story moves between phone and web dashboard.
- A big clock in the corner shows the time of day throughout (7:00 AM → 11:00 PM).

| Time | What we see | Caption (Roman Urdu / English) | Sound |
|------|-------------|---------------------------|-------|
| 0–4 | Time-lapse sky over a Lahore skyline silhouette, sun rising fast, clock spinning to 7:00 AM | "Subah 7 baje. 24 gaariyan. Aik banda." / "7 AM. 24 vehicles. One owner." | birds, riser |
| 4–7.5 | `KIT.logo` tagline "Fleet ka control, aap ke haath mein" | — | hit |
| 7.5–15 | 7:15 AM — phone: fleet overview: Moving 18 / Static 4 / Idle 1 / Offline 1 counting up; map with 24 vehicles leaving a depot | "Kaun nikla, kaun nahi — sab saamne" / "Live status of the whole fleet" | clicks |
| 15–22 | 10:40 AM — overspeed alert "🚚 TRK-07 Hino — Overspeed 104 km/h, M-2"; tap → map follows the truck | "Over-speed? Foran alert." / "Instant overspeed alerts" | alarm |
| 22–29 | 1:30 PM — list sorted by idle: "Idle since 12:52 — 38 min, engine ON"; caption on fuel | "Gaari khari hai, engine chal raha hai — fuel zaya" / "See idle time, save fuel" | ding |
| 29–37 | 4:00 PM — web dashboard on a laptop: Playback calendar km under dates → yesterday's route coloured by speed, P pins | "Kal gaari kahan kahan gayi? Poora din replay karein" / "Playback with km for every day" | whoosh |
| 37–45 | 6:30 PM — Reports page: trips table filling in, Export → PDF; the PDF page flies out | "Report aik click mein — PDF / Excel" / "Trips, stops, summary" | ding |
| 45–51 | 9:00 PM — office TV with TV Mode: big counts, live map | "Office ki TV par poori fleet live" / "TV Mode" | — |
| 51–53 | 11:00 PM — owner's phone on a pillow, all vehicles "Static" in their depot, moon | "Sab gaariyan ghar. Ab sukoon ki neend." | soft chord |
| 53–60 | `KIT.endCard` headline "Run your fleet from one app", sub "Web • Android • iPhone" | xmarttrack.site | end hit 53.3 |

---

## Video 5 — "Apna Tracking Business" (dealers, Roman Urdu)

- **Goal:** recruit dealers / tracker installers. **Format:** 1920×1080, 58 s. **Captions in Roman Urdu**
  as people speak (UI stays English). **Tone:** confident, business.
- Music: calm_until 7, full after.

| Time | What we see | Caption | Sound |
|------|-------------|--------------|-------|
| 0–7 | `KIT.earth` dur 7, city lahore, satellites true; at 3–6 s pins light up over Pakistani cities one by one (Karachi, Lahore, Islamabad, Faisalabad, Multan, Peshawar) with orange rings — draw them on top using the same projection idea (use `d3.geoOrthographic` with the same rotate/scale, or simply fade pins in after the zoom) | "Pakistan bhar mein tracker lagane wale dealers…" | space pad, pings |
| 7–10 | `KIT.logo` tagline "Apna tracking business — XMart Track ke saath" | — | hit |
| 10–17 | Problem: installer with a box of trackers; three floating chat bubbles: "App ka naam kya hai?", "Login bhool gaya", "Gaari nazar nahi aa rahi" | "Customer ko app, login aur support — sab aap ne dena hai" | — |
| 17–25 | Dealer portal (web): "Add customer" form fills itself (Ahmed Traders, phone 03XX-XXXXXXX), Create → "Customer created" → "Copy login" → "Copied ✓" | "Naya customer sirf 30 second mein" | typing, click |
| 25–33 | "Add vehicle": choose model (4G tracker / H20P AI Dash Cam), IMEI, SIM; ready SMS setup commands list, each turns green "Sent • Reply OK" (use `SERVER,1,xmarttrack.site,5023,0#`, `APN,internet#`, `TIMER,10,300#` — **no RELAY command**) | "Tracker setup ke SMS pehle se tayyar" | ticks |
| 33–41 | Dealer's phone: "My customers 48" list with vehicle counts; switch "All vehicles" → 612 vehicles on the map; tap the top profile button → choose "Ahmed Traders" → banner "Switched to Ahmed Traders" | "Har customer ka account aik tap par" | click |
| 41–49 | Control tiles: SMS alerts ON/OFF, WhatsApp alerts ON/OFF for all customers; "Expiring in 7 days" list with Renew buttons; counter "Renewals this month 23" | "Alerts, renewals aur poora network — aap ke control mein" | ding |
| 49–58 | `KIT.endCard` headline "XMart Track dealer banein", sub "Web • Android • iPhone", cta "xmarttrack.site" | — | end hit 49.3 |

---

## Video 6 — "Rewind Your Day" (playback)

- **Goal:** make playback feel magical. **Format:** 1080×1920, 52 s, English. **Tone:** playful, smooth.

| Time | What we see | Text | Sound |
|------|-------------|------|-------|
| 0–4 | Big analog clock, hands spinning backwards fast, calendar pages flying back; a VHS-style "◀◀ REWIND" tag | "What did your car do yesterday?" | tape rewind whoosh_down |
| 4–7.5 | `KIT.logo` tagline "Playback — rewind any day" | — | hit |
| 7.5–15 | Phone: Playback opens on a month calendar; km fade in under every date (0, 34, 105, 87 …), days without movement grey; a soft heat tint on busy days; summary "This month 1,236 km • Busiest day Sat 12 – 105 km" | "Km for every day — at a glance" | ticks |
| 15–22 | Tap "23"; map: route draws itself coloured by speed: green (< 60), orange (60–90), red (> 90), small legend | "Colours show the speed" | whoosh |
| 22–29 | Parking pins "P" pop in with labels "Parked 42 min 11:05", "Parked 1 h 15 m 14:20" | "Every stop, with how long" | pops |
| 29–37 | Player: tap 16x; car icon races along the route, timestamp racing, speed graph under the map with a moving marker | "Replay at up to 16x" | fast whoosh |
| 37–44 | Trip list slides up: Trip 1 07:42–08:31 18.4 km, Trip 2 …; tap a trip → map zooms to it | "Every trip, start to end" | click |
| 44–52 | `KIT.endCard` headline "Your car's diary, every day", sub "Playback in the XMart Track app" | xmarttrack.site | end hit 44.3 |

---

## Video 7 — "Every Buzz Means Something" (alerts)

- **Goal:** show the full alert system and the three channels. **Format:** 1080×1920, 55 s, English.
- **Opening idea:** a rhythm: the phone buzzes exactly on the beat; each beat = a different alert.

| Time | What we see | Text | Sound |
|------|-------------|------|-------|
| 0–4 | Phone lying on a wooden desk, top view; it vibrates on every beat (shake), notifications rain in from the top faster and faster | "Bzzz. Bzzz. Bzzz." then "What is your car telling you?" | buzz on beat |
| 4–7.5 | `KIT.logo` tagline "Smart alerts that matter" | — | hit |
| 7.5–40 | 8 "alert stories", ~4 s each. Each: a small scene illustration (left/top) + the real-looking notification (bottom) + one caption line: 1) Ignition on 08:05 AM — "Know when it starts"; 2) Overspeed 102 km/h — "Know when it speeds"; 3) Geofence enter "School" — "Know when it arrives"; 4) Geofence exit "Home" — "Know when it leaves"; 5) Moving while ACC is OFF — "Know when it's towed or stolen"; 6) Power cut — "Know if the wire is cut"; 7) Vibration / tow — "Know if someone touches it"; 8) Offline — "Know if the tracker loses signal" | as listed | ding per alert (alarm for 5–7) |
| 40–46 | Three columns: App push / SMS / WhatsApp-style chat (generic green bubble) with the same message in the XMart format (🚘 vehicle, alert, ⏰ Pakistan time, 📍 address, map link) | "App, SMS and WhatsApp — your choice" | — |
| 46–50 | Alert settings screen: toggles per alert type, quiet off | "Turn each alert on or off" | clicks |
| 50–55 | `KIT.endCard` headline "Never miss what matters" | xmarttrack.site | end hit 50.3 |

---

## Video 8 — "Journey of a Signal" (how it works, satellite → Earth)

- **Goal:** the "satellite to Earth" film the owner asked for, plus a simple explanation of how tracking
  works. **Format:** 1920×1080, 60 s, English. **Tone:** documentary, wonder.
- The camera FOLLOWS one glowing signal pulse the whole way.

| Time | What we see | Text | Sound |
|------|-------------|------|-------|
| 0–3 | Extreme close-up of a GPS satellite's antenna, stars around; a bright cyan pulse forms and shoots down | "20,000 km above Pakistan…" | space pad, sonar ping |
| 3–9 | `KIT.earth` with `startFromSatellite:true`, dur 7, city lahore — follow the pulse to Earth (draw an extra bright dot travelling along the main beam) | "…a signal leaves a GPS satellite." | whoosh |
| 9–12 | `KIT.logo` tagline "How XMart Track works" | — | hit |
| 12–20 | Step 1 diagram: car on a road (side view); 4 satellites above send pulses to a small tracker box under the dashboard (cutaway); "Position fix: 31.5161° N, 74.3429° E, 46 km/h, ±3 m" | "1 · The tracker hears 4+ satellites and finds its place" | pings |
| 20–28 | Step 2: tracker sends a data packet (small envelope) through a 4G tower (animated waves) | "2 · Every few seconds it sends the location over 4G" | data blips |
| 28–36 | Step 3: the packet reaches the XMart server (a stylised cloud / server rack with the logo), it checks alerts: geofence, overspeed, ignition; small icons light up | "3 · XMart server checks alerts in a split second" | ticks |
| 36–46 | Step 4: lines fan out to a phone (app map with moving car), a laptop (web dashboard), and an SMS/chat bubble | "4 · You see it live — app, web, SMS, WhatsApp" | dings |
| 46–52 | Reverse: tap "Engine Cut-off" on the phone → command travels back phone → server → tower → tracker; car stops | "And your commands travel back — engine off in seconds" | power-down |
| 52–60 | `KIT.endCard` headline "Space technology. In your pocket." | xmarttrack.site | end hit 52.3 |

---

## Video 9 — "Fikr Khatam" (family safety, Roman Urdu)

- **Goal:** emotional family story: parents relax because they can see the car. **Format:** 1080×1920,
  56 s. **Captions in Roman Urdu, as people speak.** **Tone:** warm, gentle. Music key +2 (`--key 2`) for a brighter feel.

| Time | What we see | Caption | Sound |
|------|-------------|--------------|-------|
| 0–4 | Dawn over Lahore skyline (Minar-like silhouette, not a real logo), birds; a small white car leaves a house gate | "Subah 7 baje, beti university ke liye nikli" | birds, soft pad |
| 4–7.5 | `KIT.logo` tagline "Fikr khatam" sub "XMart Track — family safety" | — | hit |
| 7.5–15 | Mother in the kitchen (flat illustration) glances at her phone: app map, "Corolla 22 — Moving 42 km/h", route toward "University" | "Ammi ko har waqt pata hai gaari kahan hai" | gentle beat |
| 15–21 | Notification "📍 Entered University 07:41 AM"; mother smiles | "University pohanch gayi — alert khud aa gaya" | ding |
| 21–28 | Father at office on the web dashboard; same car, same account (shared login on 3 phones — show 3 small phones lighting up together) | "Aik gaari, poora ghar dekh sakta hai" | — |
| 28–35 | Evening: son drives; "⚠️ Overspeed 104 km/h" alert; father calls (phone icon), next screen speed drops to 60 | "Speed zyada? Foran alert" | alarm then calm |
| 35–43 | Night: Playback of the day: calendar km, route with P pins (University 6 h, Market 25 min) | "Poora din aik nazar mein" | whoosh |
| 43–48 | Car enters "Home" geofence, green check "Home 9:42 PM", family at dinner table (flat) | "Sab ghar par. Fikr khatam." | warm chord |
| 48–56 | `KIT.endCard` headline "Apne ghar walon ko mehfooz rakhein" sub "Android & iPhone app" | — | end hit 48.3 |

---

## Video 10 — "Har Gaari, Aik App" (every vehicle type)

- **Goal:** show XMart Track is for every vehicle: bike, car, rickshaw-style loader, truck, bus, excavator,
  boat; plus the app's look and options. **Format:** 1080×1920, 52 s. **Language:** Roman Urdu headline +
  English sub. **Tone:** fast, colourful, fun.

| Time | What we see | Caption | Sound |
|------|-------------|---------|-------|
| 0–4 | Fast morph on the beat, centre screen, big icons from `shared/assets/vehicles`: motorcycle → sedan → pickup → truck → bus → excavator → boat (each 0.5 s, with a colour burst) | "Bike ho ya truck…" | beat from 0 (calm_until 0) |
| 4–7.5 | `KIT.logo` tagline "Har gaari, aik app" | — | hit |
| 7.5–15 | Map with many vehicle types moving on roads (drawn map), each with its own icon and colour; name labels above them | "Har gaari ka apna icon aur rang" / "Choose icon and colour" | pops |
| 15–22 | List screen: rows with icons + status badges Moving / Static / Idle / Offline and "Idle since 10:42", "Today 148 km" | "Kaun chal rahi hai, kaun khari hai" / "Status at a glance" | ticks |
| 22–29 | Map style switcher: normal → satellite-style (drawn dark green fields, roads) → night | "Map, satellite ya night" / "Map styles" | whoosh |
| 29–36 | Commands sheet for a vehicle: Engine cut-off, Resume engine, Upload interval (10 s), Locate now; tap Locate → reply "Location sent" | "Commands aik tap par" / "Commands from the app" | clicks |
| 36–43 | Bike scene: delivery rider; geofence "Area A"; exit alert; "Rider left the delivery area" | "Delivery bikes bhi control mein" / "Geofence alerts for bikes" | ding |
| 43–52 | `KIT.endCard` headline "Har gaari, aik app", sub "Car • Bike • Truck • Bus • Machinery" | xmarttrack.site | end hit 43.3 |
