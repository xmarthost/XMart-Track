# Video 2 — "Car stolen? Stop it from your phone."

`XMart-Anti-Theft.mp4` — vertical Reel 1080×1920, 30 fps, 30 s, H.264 + AAC. All demo data (Civic 19, made-up
address/time/link), own drawn map and illustrations, generated music, no third-party brands.

## Prompt

A short night-time story: a car is stolen at 2:40 AM, the owner gets app + SMS + chat alerts, watches the car
live on the map leave the "Home" geofence, taps Engine Cut-off, confirms, gets the reply "Engine stopped ✅" and
the car stops. Then the other anti-theft features and the end card. Night blue tension → teal/white relief.
Sound: heartbeat bass at the start, alert dings, a "power down" at engine stop, upbeat ending.

## Storyboard

| Time | Picture | Caption |
|---|---|---|
| 0–3 s | Flat night illustration: house, street lamp, parked car; a dark figure walks to the car, opens the door, lights come on, car pulls away. Red heartbeat vignette. | **2:40 AM** / "Your car is moving." |
| 3–8 s | Phone on a dark bedside lights up and buzzes: push "🚨 Vehicle moving while ACC is OFF — Civic 19", then an SMS bubble (grey) and a generic green chat bubble with the XMart alert (vehicle, alert, time, 📍 address, map link). | "App + SMS + WhatsApp / alerts — instantly." |
| 8–15 s | App map (own drawn city): car drives away with a teal trail, leaves the dashed "Home" geofence circle → red "⚠️ Geofence exit — Home" banner. Live speed card "1 s ago · Live". | "Live location, every second." |
| 15–22 s | Command sheet → tap "Engine Cut-off" → dialog "Stop the engine of Civic 19?" → tap "Stop engine" → "Command sent…" → "Reply: Engine stopped ✅". Car slows and stops, status chip turns blue "Stopped", "Engine OFF". | "One tap. Engine OFF." / "Chor gaari le kar nahi ja sakta." |
| 22–26 s | Four feature cards pop in: Geofence auto cut-off, Tow / vibration alert, Power cut alert, Command log. | "Full anti-theft protection" |
| 26–30 s | End card: logo, "XMart Track", "Protect your car 24/7", **xmarttrack.site**, "Android & iPhone app". | — |

## Rebuild

```bash
mkdir -p frames && node frames.js render frames 0 900 30   # or split the range over several processes
python3 music.py                                          # -> music.wav (30.0 s)
ffmpeg -y -framerate 30 -i frames/%05d.jpg -i music.wav -c:v libx264 -profile:v high -crf 20 -preset medium \
  -pix_fmt yuv420p -g 15 -bf 2 -c:a aac -b:a 192k -ar 48000 -shortest -movflags +faststart XMart-Anti-Theft.mp4
rm -rf frames music.wav
```

Test frames: `mkdir -p test && node frames.js test test 1,5,10`. `assets/` holds the logo, app icon and car icons
(copied from `docs/promo/source` and `mobile/assets`).
