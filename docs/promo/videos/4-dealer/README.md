# Video 4 — "Start your own GPS tracking business" (dealers / installers)

`XMart-Dealer.mp4` — 1920x1080, 30 fps, 40 s, H.264 + AAC. Own synthesized music (`music.py`), demo data only.

## Prompt
Landscape promo for GPS tracker dealers/installers: give customers your own tracking app with XMart Track.
Confident business look, teal `#007080` / white / navy `#0b1b2b`, animated pointer and taps, counting numbers,
upbeat corporate music with subtle clicks.

## Storyboard
| Time | Scene |
|---|---|
| 0–4 s | Hook (navy): "Selling GPS trackers?" / "Give your customers YOUR own tracking app." / "Apna tracking business — XMart Track ke saath." |
| 4–12 s | Dealer portal: "New customer" form types itself (Ahmed Traders, ahmed.traders, password) → Create → "Customer created" → tap "Copy login" → "Copied ✓" toast, "30s DONE" badge. Caption "New customer in 30 seconds". |
| 12–20 s | "Add vehicle" wizard: pick "4G tracker" (also H20P AI Dash Cam, 2G tracker), IMEI + SIM (03XX-XXXXXXX) type in, then 5 SMS setup commands sent one by one with green checks, "All set ✓". Caption "Add trackers with ready SMS setup". |
| 20–28 s | Phone app: tap customers button → "My customers 48" with vehicle counts (Ahmed Traders 12, City School 8, Rehman Logistics 23 …) → tap Ahmed Traders → "Switched to Ahmed Traders" + their live map. Caption "Open any customer's account in one tap". |
| 28–34 s | Dealer dashboard: counters (48 customers, 612 vehicles, 571 online, 14 expiring), SMS and WhatsApp alerts toggled ON for all customers, "Expiring in 7 days" list, renew button. Caption "Control alerts, renewals and your whole network". |
| 34–40 s | End card: logo, "Become an XMart Track dealer", xmarttrack.site, "Web • Android • iPhone". |

## Rebuild
```
python3 music.py                      # music.wav (40 s)
mkdir frames && node frames.js run frames 0 1200 30
ffmpeg -y -framerate 30 -i frames/%05d.jpg -i music.wav -c:v libx264 -profile:v high -crf 20 -preset medium \
  -pix_fmt yuv420p -g 15 -bf 2 -c:a aac -b:a 192k -ar 48000 -shortest -movflags +faststart XMart-Dealer.mp4
```
`promo.html` loads the logo and vehicle icons from `../../source/`.
