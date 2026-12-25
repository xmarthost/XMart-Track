# Video 1 — "From Space to Your Street" (brand anthem)

1080x1920, 60 s, English. Script: `../SCRIPTS.md`, section "Video 1".

| Time | Scene |
|------|-------|
| 0–8 | `KIT.earth` with `startFromSatellite` (close behind a GPS satellite → Earth → beams on Lahore, GPS lock HUD → dive). Captions "31 satellites. Watching over every road." / "One signal. One location. Every second." |
| 8–11 | `KIT.logo` (real logo), "Smart GPS Tracking" / "Pakistan's own tracking platform" |
| 11–17 | Phone over a dusk Lahore map with moving cars; app map follows LEA-4521 Hilux; list rows slide up (Moving / Idle / Static / Offline) |
| 17–23 | Playback: December calendar with km under every date → tap 23 → speed-coloured route, P pins, 16x, stats, speed graph |
| 23–29 | Lock screen: Ignition ON, Overspeed 102 km/h, Geofence exit — Home; then SMS bubble and WhatsApp bubble |
| 29–35 | Commands → Engine Cut-off → confirm → Sending… → "Reply: Engine stopped" → car stops, status red |
| 35–41 | AI dash cam: CH1 Road + CH2 Driver live tiles, eyes close → "Driver tired / sleeping" alarm with photo |
| 41–47 | Laptop web dashboard (counters, map, Reports with PDF/Excel) + office TV in TV Mode |
| 47–52 | Dealer portal: customers list → "Switched to Ahmed Traders" |
| 52–60 | `KIT.endCard` "From space to your street" / "Track. Protect. Relax." / xmarttrack.site |

Rebuild:
```
python3 ../shared/music.py --dur 60 --cues cues.json --out music.wav
node ../shared/render.js video promo.html 1080 1920 60 XMart-01-Space-to-Street.mp4 music.wav
```
