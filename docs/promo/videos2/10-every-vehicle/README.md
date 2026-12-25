# Video 10 — "Har Gaari, Aik App" (every vehicle type)

1080×1920, 52 s, Roman Urdu headline + English sub. Script: `../SCRIPTS.md`, section "Video 10".

| Time | Scene | Caption |
|------|-------|---------|
| 0–4 | Vehicle morph on the beat: bike → car → pickup → truck → bus → excavator → boat, colour bursts, 1/7 … 7/7 tray | Bike ho ya truck… |
| 4–7.5 | Real logo (`KIT.logo`), tagline, row of vehicle icons | Har gaari, aik app |
| 7.5–15 | Phone map: 9 vehicles of different types moving on drawn roads / river / construction site, name labels; tap "Van 04" → icon + colour sheet → Van + teal → Save | Har gaari ka apna icon aur rang / Choose icon and colour |
| 15–22 | List: status chips count up, rows with Moving / Idle / Static / Offline, "Idle since 10:42", "Today 148 km"; tap Idle filter, camera zooms on the row | Kaun chal rahi hai, kaun khari hai / Status at a glance |
| 22–29 | Map type sheet: Normal → Satellite → Night with circular wipes, cars keep moving | Map, satellite ya night / Map styles |
| 29–36 | TRK-07 Hino card → Commands sheet (Engine cut-off, Resume engine, Upload interval 10 s, Locate now) → Sending… → "Location sent" | Commands aik tap par / Commands from the app |
| 36–43 | Delivery bike in geofence "Area A", leaves it → push banner, red fence, "Rider left the delivery area", App / SMS / WhatsApp | Delivery bikes bhi control mein / Geofence alerts for bikes |
| 43–52 | `KIT.endCard` "Har gaari, aik app", "Car • Bike • Truck • Bus • Machinery", xmarttrack.site, vehicle parade | — |

## Rebuild
```
cd docs/promo/videos2/10-every-vehicle
node ../shared/render.js test promo.html 1080 1920 2,5.5,10,13,18.5,24,27.5,32.5,40.5,47   # check/t*.jpg
python3 ../shared/music.py --dur 52 --cues cues.json --out music.wav
node ../shared/render.js video promo.html 1080 1920 52 XMart-10-Har-Gaari-Aik-App.mp4 music.wav
```
