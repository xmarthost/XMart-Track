# Video 7 — "Every Buzz Means Something" (alerts)

1080×1920, 55 s, English. Script: `../SCRIPTS.md`, section "Video 7".

| Time | Scene |
|------|-------|
| 0–4 | Phone on a wooden desk (top view) buzzing on the beat; notifications stack and rain in; "Bzzz. Bzzz. Bzzz." → "What is your car telling you?" |
| 4–7.5 | `KIT.logo` — "Smart alerts that matter" |
| 7.5–40 | 8 alert stories (~4 s each): illustration + real-format push notification + caption: ignition on, overspeed 102 km/h, geofence enter School, geofence exit Home, moving while ACC OFF (tow), power cut, vibration, offline |
| 40–46 | Same alert as App push / SMS / WhatsApp-style chat (texts in the real XmartMessages formats) |
| 46–50 | Alert settings screen with toggles per alert type, channel chips, quiet hours Off |
| 50–55 | `KIT.endCard` — "Never miss what matters", xmarttrack.site |

Rebuild:
```
python3 ../shared/music.py --dur 55 --cues cues.json --out music0.wav
python3 buzz.py      # phone-vibration buzzes -> buzz.wav
ffmpeg -y -i music0.wav -i buzz.wav -filter_complex "[0][1]amix=inputs=2:normalize=0,alimiter=limit=0.95" -ar 48000 music.wav
node ../shared/render.js video promo.html 1080 1920 55 XMart-07-Every-Buzz.mp4 music.wav
```
