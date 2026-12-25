# Video 4 — "Fleet Owner Ka Din" (1920x1080, 60 s, Roman Urdu headline + English sub-line)

Script: `../SCRIPTS.md`, section "Video 4 — Fleet Owner Ka Din". A fleet owner's day 7 AM → 11 PM,
with a clock in the corner the whole way.

| Time | Scene |
|------|-------|
| 0–4 | Sunrise time-lapse over a Lahore skyline, big clock spins to 7:00 AM, white flash |
| 4–7.5 | Real logo (`KIT.logo`), "Fleet ka control, aap ke haath mein" |
| 7.5–15 | 7:15 AM: 24 vehicles leave the depot on a live map; phone fleet overview counts Moving/Static/Idle/Offline |
| 15–22 | 10:40 AM: overspeed alert TRK-07 Hino 104 km/h, M-2; speed gauge; tap → map follows the truck |
| 22–29 | 1:30 PM: list sorted by idle time, "Idle since 12:52", idling truck with exhaust and fuel gauge |
| 29–37 | 4:00 PM: web Playback on a laptop: km under dates, route coloured by speed, P pins, 16x replay |
| 37–45 | 6:30 PM: Reports (trips table, totals), Export → PDF, the PDF flies out |
| 45–51 | 9:00 PM: office TV in TV Mode: counts, live night map, alert ticker |
| 51–53 | 11:00 PM: phone on a pillow, all 24 vehicles Static, moon |
| 53–60 | End card (`KIT.endCard`) "Run your fleet from one app" / "Web • Android • iPhone" / xmarttrack.site |

Rebuild:
```
cd docs/promo/videos2/04-fleet-day
node ../shared/render.js test promo.html 1920 1080 2,10,18,25,33,41,48,52,56   # check/t*.jpg
python3 ../shared/music.py --dur 60 --cues cues.json --out music.wav
node ../shared/render.js video promo.html 1920 1080 60 XMart-04-Fleet-Owner-Ka-Din.mp4 music.wav
rm -rf check music.wav
```
