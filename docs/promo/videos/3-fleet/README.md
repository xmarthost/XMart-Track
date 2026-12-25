# Video 3 — "Run your fleet from one screen"

Landscape YouTube / Facebook promo, **1920 × 1080, 30 fps, 45 s**, file `XMart-Fleet.mp4`.
Made 2026-12-25 with the shared brief `docs/promo/videos/BRIEF.md`. Demo data only (made-up vehicles, no real people,
no other brands); map is our own drawn map; music is synthesized by `music.py` (no third-party audio, no voice-over).

## Prompt

> Make a 45-second landscape promo "Run your fleet from one screen" for XMart Track (web dashboard). Hook with
> kinetic text over a dark map ("12 trucks. 3 cities. Who is where?" → "Ab sab ek screen par."), then a browser
> window with the teal XMart Track web app: fleet list with status counts (Moving 4 / Stopped 46 / Idle 3 /
> Offline 6), map with many small cars gliding on drawn roads, animated pointer selects a truck and the details
> panel opens (speed, today km, idle, address). Then Playback: calendar with km under every date, click a date,
> route coloured by speed, "P" parking pins, car replaying at 16x, speed graph. Then Reports: trip table filling in,
> Export → PDF / Excel, a PDF page flies out. Then Fleet dashboard cards counting up and TV Mode on an office TV.
> End card: logo, "Start tracking today", xmarttrack.site, "Web • Android • iPhone". Clean white UI, teal brand,
> smooth zooms, pointer with click ripples, upbeat corporate music with soft clicks.

## Storyboard

| Time | Scene | On screen | Caption |
|------|-------|-----------|---------|
| 0–4 s | Hook | Dark map, 3 glowing city clusters (Lahore, Islamabad, Karachi) with 12 orange dots and "?" marks; kinetic text | "12 trucks. 3 cities. Who is where?" → "Ab sab ek screen par." |
| 4–14 s | Live tracking | Browser flies in: xmarttrack.site/monitor, status chips count up (4/46/3/6), list with speed / idle since / today km, cars moving on the map; pointer clicks LEA-4521 Hilux, zoom, details panel (62 km/h, 148.6 km today, idle today, ignition, address) | "Live tracking of the whole fleet" / "Moving · Stopped · Idle · Offline — har gaari ek nazar mein" |
| 14–24 s | Playback | Playback tab; calendar December 2026 with km under each date (zoomed), click 23 Dec (105 km); route drawn green/orange/red by speed, P pins "Parked 42 min / 1h 15m", 16x selected, car replays, speed graph with playhead, trip list | "Every trip, replayed — km under every date" |
| 24–32 s | Reports | Trip report: summary boxes, table rows slide in, total; pointer opens Export → PDF / Excel, clicks PDF; PDF page flies out, "✓ PDF ready" | "Reports in one click" |
| 32–38 s | Dashboard + TV | Fleet dashboard cards count up (4,812 km today, 4 moving now, 27 alerts, 5 expiring subscriptions), bar chart, status donut; click TV Mode → office wall with a TV showing the dark TV-Mode screen (big status counts, live map, overspeed alert) | "Fleet dashboard + TV Mode for your office" / "Office ki screen par poora fleet, live" |
| 38–45 s | End card | Logo, rings | "Start tracking today" · **xmarttrack.site** · "Web • Android • iPhone" |

## Rebuild

```
node frames.js test test 2,9,16.6,20,29.5,36.8,41      # check single frames
mkdir frames && node frames.js all frames 0 1350 30     # (or split the range over 4 processes)
python3 music.py                                        # -> music.wav, 45.0 s
ffmpeg -y -framerate 30 -i frames/%05d.jpg -i music.wav -c:v libx264 -profile:v high -crf 20 -preset medium \
  -pix_fmt yuv420p -g 15 -bf 2 -c:a aac -b:a 192k -ar 48000 -shortest -movflags +faststart XMart-Fleet.mp4
```
`assets/` holds copies of the logo and vehicle icons from `docs/promo/source`.
