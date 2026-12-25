# XMart Track promo videos 11 and 12: research and scripts

Both are 9:16 reels (1080x1920, 30 fps) with the same background music style, the real logo, and the shared end
card (`xmarttrack.com`, Google Play / App Store badges, "A project of XMart Group of Companies").
Built with `../videos2/shared/kit.js`, the same way as videos 1-10.

## Research (December 2026)

**What people complain about in tracking apps.** Sources: app-store and forum reviews of tracker apps in
Pakistan and abroad.
- The tracker shows "Not reporting" or offline for days, and complaints to the helpline go nowhere.
- The location arrives hours, even a day, late. Some apps show only a generic "driving" icon instead of live movement.
- The location is wrong or jumps far away. One user saw the car 50 miles off.
- The car shows as moving when it is parked. No alert comes when the car actually moves.
- Login hangs on a loading screen, the app says the password is wrong, or it crashes after an update.
- Support does not answer, technicians never come, and every staff member gives a different answer.
- Renewals and charges continue after the customer has asked to stop.

Sources:
- [PakWheels forum: best tracking companies in Pakistan](https://www.pakwheels.com/forums/t/best-tracking-companies-in-pakistan-share-your-reviews-please/1445151)
- [Trustpilot reviews of a Pakistani tracker](https://uk.trustpilot.com/review/alphatrack.pk)
- [Cartrack App Store reviews](https://apps.apple.com/us/app/cartrack-gps-vehicle-fleet/id498444696?see-all=reviews&platform=iphone)
- [Tracki negative reviews](https://appsupports.co/1457181631/tracki-gps/negative-reviews)
- [Vehicle Tracker on Google Play](https://play.google.com/store/apps/details?id=com.gps.vehicletracker&hl=en_CA&gl=US)
- [Easytrax on Google Play](https://play.google.com/store/apps/details?id=com.bd.easytraxstandard&hl=en_US)

**How a "switching" ad works: Before → After → Bridge, a softer form of Problem-Agitate-Solve.**
- Show the moment the viewer feels the pain. Keep it short; the agitation is quick cuts, not a lecture.
- Show the relief. It only works when the "after" is specific and believable, e.g. "updated 2 s ago" rather
  than "better tracking".
- Then show the bridge: the product.

Sources:
- [StoryPrompt: Before-After-Bridge](https://storyprompt.com/blog/before-after-bridge)
- [StoryPrompt: the PAS framework](https://storyprompt.com/blog/problem-agitate-solution-the-pas-storytelling-framework)
- [RevenueCat: informed empathy in ad creatives](https://www.revenuecat.com/blog/growth/informed-empathy-user-interviews-ad-creatives.md)
- [Coinis: problem-solution ads](https://coinis.com/blog/problem-solution-ad-image-preset-coinis)

**How a launch teaser works.**
- A teaser builds curiosity; it does not sell every feature. It needs one hook.
- Keep it under 60 s, and make it vertical for Reels and Shorts.
- Set and behind-the-scenes promos perform well. In the *Barbie* campaign, production-design and set clips
  were the best performers, and raw "on set" footage makes viewers feel they are there.
- The classic film devices: a countdown leader, a clapperboard that swings in and snaps shut, the camera
  viewfinder, and a big title with the date at the end.

Sources:
- [Vimeo: how to make a teaser video](https://vimeo.com/blog/post/how-to-make-a-teaser-video/)
- [Adobe: what is a teaser video](https://www.adobe.com/creativecloud/video/hub/ideas/what-is-a-teaser-video.html)
- [No Film School: film marketing trends from a Barbie campaign insider](https://nofilmschool.com/film-marketing-trends-barbie-insider)
- [StudioBinder: how to make a movie trailer](https://studiobinder.com/blog/how-to-make-a-movie-trailer)
- [Seedance: AI movie behind-the-scenes video](https://www.seedance.tv/blog/ai-movie-behind-the-scenes-video)

**Rules for these two videos**
- **No real competitor.** No real company name, logo, colours or screen. The old app is a made-up grey
  "Old Tracker" with no brand.
- **No fake reviews.** No star ratings and no customer quotes presented as real. The man in video 11 is a
  story character, clearly a story.
- **Language.** Video 11 is natural Roman Urdu with the usual English words (live, location, alert, app,
  login). Video 12 is mostly English, with one Roman Urdu line.
- **Demo data only.**
- **Captions for sound-off viewing.** Keep 9:16 safe zones: nothing important in the top 10% or the bottom 20%.

---

## Video 11: "Bas, Bohat Ho Gaya" (54 s, Roman Urdu)

Story: Imran (a story character, fleet of 6 cars, Lahore) has used tracking apps for years and is fed up.
Hook at 0 s, pain montage, the breaking point, the switch, the specific relief, then the end card.

| Time | Picture | Caption / sound |
|---|---|---|
| 0–3.5 s | **Hook.** Night, close-up of a phone with a grey, unbranded "Old Tracker" app: a spinner that never ends, "Last update: 3 ghante pehle", a car icon with "?". The phone screen glows on a dark room. | **"Gaari kahan hai? App ko bhi nahi pata."** Soft music, a clock ticks. |
| 3.5–5 s | Chapter card: "Imran — 6 gaariyan, Lahore". Typewriter text on black, then a subtitle line. | Typing sound. |
| 5–15 s | **Pain montage.** Five quick cuts of about 2 s each. Every cut is a broken old-app screen with a red stamp: (1) the map shows the car on the wrong side of the city, with a dotted line "40 km jump"; (2) a "Session expired — login again" popup over a login screen with a spinner; (3) a late notification "Ignition ON — 2 ghante pehle"; (4) device status "Not reporting — 4 din"; (5) a support chat with "Aap ki complaint number 48213 hai. Intezar karein." and a clock running. A small calendar page flips in the corner (Mon → Fri). | Rotating captions: "Location ghalat." / "Har roz login." / "Alert ghanton baad." / "Tracker offline, kisi ko pata nahi." / "Support? Intezar karein." A soft error buzz on each stamp. |
| 15–19 s | **Breaking point.** The camera tilts the phone; the old app icon (grey pin) is dragged into an "Uninstall" bin; a progress bar fills; the screen goes black. | **"Bas. Bohat ho gaya."** A big white line, a hit, the music drops. |
| 19–22 s | Silence, then a single notification lights the black screen: "Imran, try XMart Track". White flash. | Ding. |
| 22–26 s | `KIT.logo` reveal with the real logo; tagline "Phir mila XMart Track". | Riser and beat drop at 22.3 s. |
| 26–31 s | **Login once.** The XMart login screen. The username types quickly, "Remember me" is ticked, one tap, and the map opens immediately with 6 cars and a "Live" pill. A tiny badge: "Login aik dafa — phir har dafa seedha map". | **"Login aik dafa. Bas."** |
| 31–36 s | **Live, every second.** A close-up of the map: Hilux LEA-4521 glides smoothly on a road with a trail; a label "Updated 2 s ago" ticks 1 s → 2 s → 1 s; speed 48 km/h. A small chip: "±3 m". | **"Live location, har second update."** |
| 36–41 s | **Alerts instantly.** The car's ignition turns on; within one second a push banner reads "Ignition ON — abhi abhi · Corolla 22" with the time 08:05:12, then "Geofence se bahar — Office". Then a WhatsApp-style green bubble and an SMS bubble, both labelled in text only. | **"Alert foran — app, SMS, WhatsApp."** Dings. |
| 41–45 s | **Every day remembered.** The calendar with km under each date; tap 23 Dec; the route draws with P stops; "Aaj 148 km". | **"Har din ka record. Har km ka hisaab."** |
| 45–49 s | **Before / After board.** Two columns slide in, "Purani app" (grey) and "XMart Track" (teal). Rows, each with a red cross and a green tick drawn as icons: Location: "Ghanton purani" / "Har second" · Alerts: "Late" / "Foran" · Login: "Har roz" / "Aik dafa" · Support: "Complaint number" / "WhatsApp par seedha". | Clicks on each row. |
| 49–50.5 s | Imran's ending line on a dark card: **"Ab neend aati hai. Gaari bhi nazar mein hai."** — Imran, small "story" tag. | Music swells. |
| 50.5–54 s | `KIT.endCard`: headline "Thak gaye? Ab XMart par aa jayein", sub "Live location • Foran alerts • Aasaan app". | End hit at 50.8 s. |

Music: calm and low until 19 s, a break at 15–19 s, riser at 21 s, beat drop at 22.3 s, end hit at 50.8 s.

---

## Video 12: "The Launch — January 2027" (48 s, English, film-shoot style)

The idea is a film crew shooting the XMart Track launch film. Everything is seen as if on set: a countdown
leader, a clapperboard per scene, the camera viewfinder (REC, timecode, frame lines), soft lights and
stands, film grain and letterbox bars. It ends with a cinema title and the date.

| Time | Picture | Caption / sound |
|---|---|---|
| 0–3 s | **Film countdown leader** on black: a circle with a sweeping hand, cross-hairs, big numbers 3 → 2 → 1, scratches, projector flicker. | A beep on each number. |
| 3–6 s | **Clapperboard** swings in from the right and snaps shut. Board text: PRODUCTION "XMART TRACK" · SCENE 01 · TAKE 1 · DIRECTOR "XMart Group" · DATE "JAN 2027". | Clap (hit). "Scene one, take one." shown as a small subtitle. |
| 6–12 s | **Viewfinder shot 1, "From space".** Inside the camera frame: REC ●, timecode running from 00:00:06:00, "4K 24fps", battery, frame corners and centre cross. In the frame: `KIT.earth` spinning to Pakistan and diving to Lahore. | Lower label: "SC 01 — From space to street". |
| 12–17 s | **On-set wide shot.** A drawn studio: dark backdrop, two softbox lights on stands with glow, a camera on a slider moving left to right (parallax), and a phone on a stand at the centre with the XMart live map glowing. Small crew tags: "DOP", "LIGHTS", "SOUND" on stands. | **"We're shooting something big."** |
| 17–22 s | Clapper "SC 02 · LIVE TRACKING" snaps (a quick 0.6 s). Viewfinder close-up on the phone: the map, a car gliding, "Updated 2 s ago". Focus pull from blurred to sharp. | "Live tracking — every second." Clap. |
| 22–27 s | Clapper "SC 03 · ALERTS". Viewfinder: the phone buzzes with three notifications stacking (Ignition ON, Overspeed 102 km/h, Geofence exit). | "Alerts the moment it happens." |
| 27–32 s | Clapper "SC 04 · AI DASH CAM". Viewfinder: two camera tiles (road and driver) with an AI box on the face; red edge flash; "Driver tired" alert. | "AI that watches the road with you." |
| 32–36 s | Clapper "SC 05 · ENGINE OFF". Viewfinder: Commands → Engine Cut-off → "Engine stopped ✓"; the car stops. | "Your car. Your control." |
| 36–38.5 s | Director's monitor: "CUT! That's a wrap." text, then quick white flashes of the 4 scenes (3 frames each). | Clap, then a riser starts. |
| 38.5–44 s | **Cinema title.** Letterbox bars, a dark teal sky, a lens flare sweeping across, the real logo glowing; large metallic text "XMART TRACK" → "LAUNCHING" → "JANUARY 2027" (each word slams in). Small line: "Pakistan's own smart GPS tracking". | Hit at 38.7 s, boom at 41 s. **"Ab intezar khatam hone wala hai."** (Roman Urdu line) |
| 44–48 s | `KIT.endCard`: headline "Launching January 2027", sub "Coming to Google Play & App Store". | End hit at 44.3 s, fade. |

Music: the same Am-F-C-G style, but darker — calm until 6 s (countdown beeps and a pulse), hit at 3.4 s (clap),
small claps at the 17, 22, 27 and 32 s scene changes, riser 36.5 s, big hit 38.7 s, end hit 44.3 s.
