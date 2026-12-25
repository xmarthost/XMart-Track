# Video 2 — "Aik Raat" (theft story, Roman Urdu)

1080×1920, 60 s, `XMart-02-Aik-Raat.mp4`. Script: `../SCRIPTS.md`, section "Video 2 — Aik Raat".
Captions are Roman Urdu exactly as written in the script; app UI text stays in English.

| Time | Scene | Caption |
|------|-------|---------|
| 0–6.5 | Earth at night (KIT.earth, Karachi, no satellites/HUD, night tint) with city lights, 02:40 AM chip | Karachi. Raat ke 2:40. |
| 6.5–9.5 | Real logo (KIT.logo) "XMart Track presents / Aik raat ki kahani" | — |
| 9.5–14 | Street at night: lamp, gate, parked white car; hooded figure (no face) walks in, opens the door | Gaari ghar ke bahar khari thi… |
| 14–18 | Car lights on, it rolls away; stat card 1,859 counting up ("1,859 cars stolen in Karachi in 2025 — CPLC") | Har saal hazaron gaariyan chori hoti hain |
| 18–24 | Dark bedroom, phone lights up on side table, zoom into phone: push "🚨 Vehicle moving while ACC is OFF — Civic 19 • 02:41 AM", SMS, WhatsApp (generic green bubble) | Lekin is baar phone ne foran bata diya |
| 24–31 | App map (night theme) in phone: car moving with teal trail, leaves dashed "Home" circle → "⚠️ Geofence exit — Home"; card 44 km/h • 1 s ago • Live | Gaari kahan ja rahi hai — sab live nazar aa raha hai |
| 31–39 | Tap "Engine Cut-off" → "Stop the engine of Civic 19?" → "Stop engine" → "Sending…" → "Engine stopped ✅"; car slows to 0, status Static | Aik tap — engine band |
| 39–45 | Full-screen map, police car with red/blue lights arrives, "Recovered ✅ 02:58 AM" card with relieved owner (flat); "Dramatised story" | 17 minute mein gaari wapas |
| 45–52 | Four cards: Power cut alert, Tow / vibration alert, Geofence auto cut-off, Command log | Chor taar kaate ya gaari uthaye — aap ko pata chal jayega |
| 52–60 | KIT.endCard "Apni gaari ko mehfooz banayein", xmarttrack.site, Android & iPhone app | — |

## Rebuild
```
cd docs/promo/videos2/02-aik-raat
node ../shared/render.js test promo.html 1080 1920 3,8,12,16,21,27,34,42,48,56   # check/t*.jpg
python3 ../shared/music.py --dur 60 --cues cues.json --out music.wav
node ../shared/render.js video promo.html 1080 1920 60 XMart-02-Aik-Raat.mp4 music.wav
rm -rf check music.wav
```
