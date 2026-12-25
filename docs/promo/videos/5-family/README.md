# Video 5 — "Peace of mind for your family car" (personal users)

`XMart-Family.mp4` — vertical Reel 1080x1920, 30 fps, 30.0 s, H.264 + AAC. Warm and friendly; no voice-over.

## Prompt
Peace-of-mind video for families: a mother waiting at night for her son, then the XMart Track app shows the
family car live, sends alerts (started, overspeed, entered Home), replays the day from a calendar that shows km
under every date, and the car arrives home. Warm evening colours turn into bright teal/white. Gentle piano-like
synth, soft beat, soft notification chimes. Demo data only (Corolla 22, made-up places), no real people or brands.

## Storyboard
| Time | Scene | Caption |
|---|---|---|
| 0–3 s | Flat illustration: mother on the sofa, wall clock at 9:30 PM, moon in the window, thought bubble with a car; clock ticks | "Beta abhi tak ghar nahi aaya?" · 9:30 PM … still not home |
| 3–9 s | Phone rises, app opens (logo splash) to the live map: Corolla 22 moving along a teal trail towards the "Home" geofence; card "Moving 48 km/h", address, ACC ON, Today 38.6 km | "See your car live, anytime" |
| 9–14 s | Push notifications stack softly with chimes: Vehicle started (ACC ON) 8:05 PM · Overspeed 102 km/h · Entered Home 9:42 PM | "Know when it starts, speeds, arrives" · Push alerts · SMS · WhatsApp |
| 14–21 s | Playback: December calendar with km under each date (busiest day highlighted), tap today (24), route replays coloured by speed with "P" parking pins, 16x, day stats and trip list | "Where did it go today?" · Replay the whole day. |
| 21–25 s | Background turns teal/white; map zooms in, the car reaches Home, green "✓ Home 9:42 PM" badge; badges Urdu-friendly support · Pakistan time · Android & iPhone | "Gaari kahan hai? Ab har waqt pata hai." |
| 25–30 s | End card: logo, "Family safety starts here", xmarttrack.site, "Android & iPhone app" | — |

## How to rebuild
```
python3 music.py                                   # -> music.wav (30.0 s)
mkdir frames && node frames.js all frames 0 900 30 # (or 4 parallel ranges)
ffmpeg -y -framerate 30 -i frames/%05d.jpg -i music.wav -c:v libx264 -profile:v high -crf 20 -preset medium \
  -pix_fmt yuv420p -g 15 -bf 2 -c:a aac -b:a 192k -ar 48000 -shortest -movflags +faststart XMart-Family.mp4
```
`promo.html` draws every frame on a canvas from `render(t)`; it loads the logo from `../../source/` and the car
icon from `mobile/assets/cars/`. Test frames: `node frames.js test out 1,5,10`.
