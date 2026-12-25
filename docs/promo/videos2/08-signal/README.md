# Video 8 — "Journey of a Signal" (16:9, 60 s, English)

Script: `../SCRIPTS.md`, section "Video 8 — Journey of a Signal". The camera follows one signal pulse:
GPS satellite → Earth (Lahore) → logo → tracker in the car (4 satellites, position fix) → 4G tower
(data packets every 10 s) → XMart server (alert checks) → app / web / SMS / WhatsApp → engine cut-off
command travels back → end card "Space technology. In your pocket."

| Time | Scene |
|------|-------|
| 0–3 | Close-up of a GPS satellite over Earth, pulse charges and shoots down — "20,000 km above Pakistan…" |
| 3–9 | `KIT.earth` (startFromSatellite, dur 7, Lahore) + hero pulse along the main beam — "…a signal leaves a GPS satellite." |
| 9–12 | `KIT.logo` "How XMart Track works" |
| 12–20 | Step 1: Hilux on a Lahore road, x-ray tracker, 4 satellites ping, position-fix card |
| 20–28 | Step 2: packets via 4G tower every 10 s, data packet card |
| 28–36 | Step 3: XMart server rack, 5 alert checks (geofence, overspeed, ignition ALERT, power, tow) |
| 36–46 | Step 4: fan-out to phone app (notification), web dashboard (toast), SMS + WhatsApp bubbles |
| 46–52 | Engine cut-off: confirm → sending → phone → server → tower → tracker, car stops, "Engine stopped" |
| 52–60 | `KIT.endCard` "Space technology. In your pocket." xmarttrack.site |

Rebuild:
```
cd docs/promo/videos2/08-signal
node ../shared/render.js test promo.html 1920 1080 1,5,14,22,30,40,48,55   # check/t*.jpg
python3 ../shared/music.py --dur 60 --cues cues.json --out music.wav
node ../shared/render.js video promo.html 1920 1080 60 XMart-08-Journey-of-a-Signal.mp4 music.wav
```
