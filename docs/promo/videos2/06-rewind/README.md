# Video 6 — "Rewind Your Day" (Playback)

1080×1920, 52 s, English. Script: `../SCRIPTS.md` → "Video 6 — Rewind Your Day".

| Time | Scene |
|------|-------|
| 0–4 | VHS rewind: analog clock spinning backwards, calendar pages flying, car reversing on a road, "◀◀ REWIND" + timecode 25.12 → 23.12; hook "What did your car do yesterday?" |
| 4–7.8 | `KIT.logo` — "Playback — rewind any day" |
| 7.5–15 | Phone: Playback calendar, km under every date, grey 0-km days, heat tint, month summary "1,236 km • Busiest day Sat 12 – 105 km"; tap "23" |
| 15–22 | Map: route draws itself coloured by speed (< 60 green, 60–90 orange, > 90 red), legend, speed graph |
| 22–29 | Sheet lowers, "P" pins pop in with "Parked 42 min 11:05", "Parked 1 h 15 m 14:20" … |
| 29–37 | Tap 1x → 16x; car races along the route (follow camera), clock and speed race, graph marker moves |
| 37–44 | Trip list slides up (5 trips), tap Trip 2 → map zooms to it (A/B markers, trip card) |
| 44–52 | `KIT.endCard` "Your car's diary, every day" / "Playback in the XMart Track app" / xmarttrack.site |

Demo data only (LEA-4521 Hilux, December 2026).

## Rebuild
```
cd docs/promo/videos2/06-rewind
node ../shared/render.js test promo.html 1080 1920 2,6,10,18,25,33,40,48   # check/t*.jpg
python3 ../shared/music.py --dur 52 --cues cues.json --out music.wav
node ../shared/render.js video promo.html 1080 1920 52 XMart-06-Rewind-Your-Day.mp4 music.wav
rm -rf check music.wav
```
