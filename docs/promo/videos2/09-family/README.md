# Video 9 — "Fikr Khatam" (family safety, Roman Urdu)

1080x1920, 56 s, `XMart-09-Fikr-Khatam.mp4`. Script: `../SCRIPTS.md`, section "Video 9 — Fikr Khatam".

| Time | Scene | Caption |
|------|-------|---------|
| 0–4 | Dawn over a Lahore-style skyline, birds, gate opens, white Corolla drives out, "7:00 AM" | Subah 7 baje, beti university ke liye nikli |
| 4–7.5 | `KIT.logo` "Fikr khatam" / "XMart Track — family safety" | — |
| 7.5–15 | Kitchen, Ammi with phone → big phone: app map, car moving on route to University, "Corolla 22 Moving 42 km/h" | Ammi ko har waqt pata hai gaari kahan hai |
| 15–21 | Car enters University geofence, notification "Corolla 22 entered University 07:41 AM", Ammi smiles | University pohanch gayi — alert khud aa gaya |
| 21–28 | Abbu at office, web dashboard; 3 phones (Ammi/Abbu/Bhai) light up from one account | Aik gaari, poora ghar dekh sakta hai |
| 28–35 | Evening drive, gauge to 104, Overspeed alert, "Abbu calling…", speed drops to 60 | Speed zyada? Foran alert |
| 35–43 | Night: Playback screen, calendar with km per day, speed-coloured route, P pins (University 6h 02m, Market 25m), 16x, trip list | Poora din aik nazar mein |
| 43–48 | Dark map, car enters Home geofence, "Home 9:42 PM" ✓, family dinner | Sab ghar par. Fikr khatam. |
| 48–56 | `KIT.endCard` "Apne ghar walon ko mehfooz rakhein" / "Android & iPhone app" | — |

Rebuild (from this folder):
```
node ../shared/render.js test promo.html 1080 1920 2,9,16.5,26.5,30.5,38,44.8,50
python3 ../shared/music.py --dur 56 --key 2 --cues cues.json --out music.wav
node ../shared/render.js video promo.html 1080 1920 56 XMart-09-Fikr-Khatam.mp4 music.wav
```
