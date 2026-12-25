# Video 5 — "Apna Tracking Business" (dealers, Roman Urdu captions)

1920×1080, 58 s, `XMart-05-Apna-Business.mp4`. Script: `../SCRIPTS.md`, section "Video 5".

| Time | Scene | Caption |
|------|-------|---------|
| 0–7 | `KIT.earth` (Lahore) + pins over Karachi, Lahore, Islamabad, Faisalabad, Multan, Peshawar, network lines, "Dealer network 6/6 cities" | Pakistan bhar mein tracker lagane wale dealers… |
| 7–10 | `KIT.logo` real logo | Apna tracking business — XMart Track ke saath |
| 10–17 | Installer with a box of trackers, 3 customer chat bubbles, missed calls | Customer ko app, login aur support — sab aap ne dena hai |
| 17–25 | Dealer portal on laptop: Add customer (Ahmed Traders) → Create → Account created → Copied ✓, stopwatch 0:28 | Naya customer sirf 30 second mein |
| 25–33 | Add vehicle: 4G tracker / H20P, IMEI, SIM; SMS setup commands SERVER / APN / TIMER turn "Sent • Reply OK"; phone with SMS thread | Tracker setup ke SMS pehle se tayyar |
| 33–41 | Dealer's phone: My customers 48 → All vehicles 612 on the map → customer picker → "Switched to Ahmed Traders" | Har customer ka account aik tap par |
| 41–49 | SMS / WhatsApp alert switches, Expiring in 7 days + Renew, Renewals this month 23 | Alerts, renewals aur poora network — aap ke control mein |
| 49–58 | `KIT.endCard` "XMart Track dealer banein", Web • Android • iPhone, xmarttrack.site | — |

No RELAY command is shown. Demo data only.

## Rebuild
```
cd docs/promo/videos2/05-dealer
node ../shared/render.js test promo.html 1920 1080 2,12,20,30,37,46,52     # check/t*.jpg
python3 ../shared/music.py --dur 58 --cues cues.json --out music.wav
node ../shared/render.js video promo.html 1920 1080 58 XMart-05-Apna-Business.mp4 music.wav
rm -rf check music.wav
```
