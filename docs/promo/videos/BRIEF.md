# XMart Track — 5 promo videos (shared brief)

Made 2026-12-25. One agent per video; each works only in its own folder `docs/promo/videos/<n>-<name>/`.

## What XMart Track is (facts to use)

GPS vehicle tracking platform for Pakistan (website xmarttrack.site, Android + iOS app "XMart Track").
- Live tracking on the map, smooth moving cars, status colours: moving green, stopped blue, idle orange,
  offline red. List shows speed, "idle since", today's km.
- Playback: calendar first (km driven shown under every date), route coloured by speed, parking "P" pins,
  up to 16x speed, speed graph, trip list.
- Alerts in the app (push), by SMS and WhatsApp: ignition on/off, overspeed, geofence enter/exit, power cut,
  vibration/tow, moving while ACC is off. Pakistan time.
- Engine cut-off / resume by command from the app (with confirmation, command log, reply shown).
- Geofences with automatic engine cut-off option and city search.
- AI dash cams (H20P): live HD video of 2 cameras (road + driver) in the app and web; AI alarms with the
  camera's photo inside the notification: driver tired/sleeping, yawning, phone, smoking, not looking at
  the road, driver not in seat, seat belt, collision warning, leaving the lane, too close, pedestrian.
- Reports: trips, stops, summary; export PDF / Excel; fleet dashboard; objects list with subscription expiry.
- Dealers: own dealer portal, add customers (login copied in one tap), add vehicles with SMS setup
  commands, switch into a customer's account, see all customers' vehicles with one switch, SMS / WhatsApp
  alerts on or off per dealer. TV Mode for an office screen.

## Rules for every video

- Brand: teal `#007080` (dark `#00525e`), white, navy `#0b1b2b` for dark scenes; font Inter/Roboto/Noto Sans
  (installed). Logo: `docs/promo/source/logo.png`, `logo-full.png`, `mobile/assets/icon.png`.
  Vehicle icons: `docs/promo/source/v/*.png`, `mobile/assets/vehicles`, `mobile/assets/cars`.
  Real UI to copy the look from: `docs/screenshots/*/*.png`, `docs/appstore`, `docs/play`.
- Demo data only: made-up vehicle names (e.g. "LEA-4521 Hilux", "Corolla 22"), no real phone numbers
  (use 03XX-XXXXXXX style masked), no real people, no e-mails.
- No other company's brand or logo (no WhatsApp/Google/Apple logos, no WanWay, IMOU, Micodus). WhatsApp and
  SMS = simple generic green / grey chat bubbles; map = own drawn map in soft map colours (roads, blocks,
  park, water) or d3 shapes in `docs/promo/source/lib`. Do not download map tiles or stock media.
- Hook in the first 2–3 seconds (problem or strong visual), one message per video, captions large and
  readable with the sound off, keep text out of the bottom 15 % and top 10 % on 9:16 (platform buttons).
  End card: logo, call to action, **xmarttrack.site**, "Android & iPhone app".
- Captions: English, with one short Roman Urdu line where it helps (e.g. "Gaari kahan hai? Ab pata hai.").
- Music: generate your own with Python (numpy + scipy are installed), like `docs/promo/source/music.py`;
  soft beat, fade in/out, small "ding" sounds for alerts. No voice-over, no third-party audio.

## How to make it (same pipeline as `docs/promo/source`)

1. `promo.html` with a `render(t)` function that draws the frame for time t (seconds) — deterministic,
   no CSS transitions or timers (use `t` for every animation). Use canvas or DOM.
2. Frames with Playwright (preinstalled; `require('playwright')`, `chromium.launch()` with no options):
   copy `docs/promo/source/frames.js` and adapt the viewport. 30 fps. Check a few test frames
   (`node frames.js test out 1,5,10`) and LOOK at them before rendering everything.
3. `python3 music.py` → `music.wav` exactly as long as the video.
4. `ffmpeg -y -framerate 30 -i frames/%05d.jpg -i music.wav -c:v libx264 -profile:v high -crf 20 -preset medium
   -pix_fmt yuv420p -g 15 -bf 2 -c:a aac -b:a 192k -ar 48000 -shortest -movflags +faststart <name>.mp4`
5. Check the result: `ffprobe`, and extract 4–6 frames (`ffmpeg -ss T -i x.mp4 -frames:v 1 check-T.jpg`) and
   look at them: no cut-off text, no overlaps, nothing empty.
6. Delete `frames/` when done (disk space). Keep `promo.html`, `frames.js`, `music.py`, the MP4, and a
   `README.md` with the prompt/storyboard. Do not commit or push; do not touch files outside your folder.
