# Video 3 — "The 3 Seconds That Matter" (AI dash cam)

1920×1080, 60 s, English. Script: `../SCRIPTS.md`, section "Video 3".
Output: `XMart-03-AI-DashCam.mp4`. Source: `promo.html` (canvas, uses `../shared/kit.js`), music cues: `cues.json`.

Scenes: 0–4 driver's view at night, eyes closing · 4–6 M-3 fact (NHMP) · 6–9 "Driver tired / sleeping" notification ·
9–12 real logo · 12–20 H20P product shot with labels · 20–30 8 driver alarms · 30–37 road AI boxes ·
37–45 live video on web + phone · 45–51 alarm list → details → full photo · 51–60 end card.

Rebuild (from this folder):
```
node ../shared/render.js test promo.html 1920 1080 1,7.5,17,27,33,40,48   # check/*.jpg
python3 ../shared/music.py --dur 60 --cues cues.json --out music.wav
node ../shared/render.js video promo.html 1920 1080 60 XMart-03-AI-DashCam.mp4 music.wav
```
