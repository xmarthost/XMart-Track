# Video 1 — "AI Dash Cam: it sees what you can't"

Vertical Reel, 1080x1920, 30 fps, 32 s. File: `XMart-AI-DashCam.mp4`.

## Prompt
One message: the XMart Track AI dash cam warns you the moment a driver falls asleep, uses the phone or is in
danger on the road — with a photo inside the alert — and lets you watch both cameras live from anywhere.
Dark navy night scenes, teal accents, white UI cards, smooth easing, a "ding" on every alert/card,
tense low synth for the hook, upbeat after it. Demo data only (LEA-4521 Hilux), no real people, no other brands.

## Storyboard
| Time | Scene |
|---|---|
| 0–3 s | HOOK: night road with moving lane dashes, flat illustrated tired driver whose eyelids keep lowering, "zzz", speed chip "90 km/h", caption **"Driver sleeping at 90 km/h?"**, pulsing red screen edge. Low drone + heartbeat. |
| 3–8 s | Phone pops up (lock screen 02:14). Push notification slides in: "🚘 LEA-4521 Hilux — 😴 Driver tired / sleeping • 02:14" with a night-vision cabin photo and a green face box. Second card "Location sent • GT Road". Caption **"Alarm + photo, in seconds"**. Ding. |
| 8–16 s | 8 AI alarm cards pop in one by one with a rising ding each: Phone use, Smoking, Not looking at road, Seat belt (Driver cam); Collision warning, Leaving the lane, Too close, Pedestrian ahead (Road cam). Line "+ tired • yawning • driver not in seat". Caption **"Driver camera + road camera AI"**. |
| 16–23 s | App Video screen: live tiles "CH1 Road" and "CH2 Driver", green LIVE dots, "HD 720p", KB/s counters ticking, Recordings / Photos buttons. Caption **"Live HD video — from anywhere"** + "Recordings & photos from the memory card". |
| 23–27 s | Own drawn map, car drives the route, "😴 Driver tired!" bubble pops (ding). Roman Urdu card: **"Driver so jaye ya phone chalaye — aap ko foran pata chalega."** |
| 27–32 s | End card: XMart Track logo, "AI Dash Cam + GPS Tracking", **xmarttrack.site**, "Android & iPhone app". |

## Rebuild
```
node frames.js test test 1,5,10            # look at test frames
mkdir frames && node frames.js all frames 0 960 30
python3 music.py                           # music.wav, 32.0 s
ffmpeg -y -framerate 30 -i frames/%05d.jpg -i music.wav -c:v libx264 -profile:v high -crf 20 -preset medium \
  -pix_fmt yuv420p -g 15 -bf 2 -c:a aac -b:a 192k -ar 48000 -shortest -movflags +faststart XMart-AI-DashCam.mp4
```
`promo.html` loads the logo and car icon from `../../source/`.
