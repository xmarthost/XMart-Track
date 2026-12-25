# Round 2 production brief (read fully before starting)

Scripts: `docs/promo/videos2/SCRIPTS.md` (read section 0 "Language rule", section 1 research, the table, and
YOUR video's script). Follow your script's timings and texts closely; you may improve visuals, but do not
shorten the video and do not change the captions' meaning.

## Quality bar
- Watch the reference reel the owner liked: extract frames from `docs/promo/XMart-Track-Reel.mp4`
  (`ffmpeg -ss 20 -i ... -frames:v 1 x.jpg` at 6–8 times) and match its richness: real-looking app screens
  (white cards, status badges, map with roads, smooth moving cars), many small details, smooth camera moves
  (zoom / pan / tilt of phone and laptop), never a static slide for more than ~2 s.
- Real app look: `docs/screenshots/*/*.png`, `docs/appstore/screenshots-6.9/`, `docs/play/screenshots/`.
- Every scene animates: elements slide/scale in with easing, counters count, cars move, pointer taps with
  ripples. Cross-fade or flash/whip transitions between scenes (0.3–0.5 s).
- Text: big and readable on a phone; 9:16 → keep text out of the top 10 % and bottom 15 %.

## Language
- English videos: short, punchy English.
- Roman Urdu videos: natural spoken Pakistani lines, keep English words people use (live, location, alert,
  engine, app, update, report). **Never Urdu script, never word-by-word translations** ("zinda location" is
  wrong; "Live location, har second update" is right). Use the lines from the script as written.

## Shared kit — USE IT (`docs/promo/videos2/shared/`)
Page skeleton (your folder is `docs/promo/videos2/<nn>-<name>/`):
```html
<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;overflow:hidden;background:#000}</style></head>
<body><canvas id="c"></canvas>
<script src="../shared/d3.min.js"></script><script src="../shared/topojson-client.min.js"></script>
<script src="../shared/world50.js"></script><script src="../shared/kit.js"></script>
<script>
const c=document.getElementById('c'); c.width=innerWidth; c.height=innerHeight; const ctx=c.getContext('2d'), W=c.width, H=c.height;
window.READY = KIT.load({ car: '../shared/assets/vehicles/sedan-blue.png' });   // extra images, optional
window.render = (t) => { /* draw the frame for time t (seconds), deterministic, no timers */ };
</script></body></html>
```
- `KIT.earth(ctx,W,H,u,{city:'lahore'|'karachi'|..., cityName, satellites, hud, dur, startFromSatellite})` —
  space → spinning Earth → satellites + beams → GPS lock HUD → dive into the city, ends in a white flash.
- `KIT.logo(ctx,W,H,u,{tagline, sub, light})` — the **real logo** reveal (3–3.5 s). Every video uses it.
- `KIT.endCard(ctx,W,H,u,{headline, sub, cta:'xmarttrack.site', small})`.
- `KIT.caption(ctx,W,H,alpha,main,sub,{pos:'top'|'bottom'})`, `KIT.phone(ctx,x,y,w,drawScreen,{tilt})`,
  `KIT.pointer(ctx,x,y,u,clickAt,{kind:'tap'|'mouse',S})`, `KIT.text(...)`, `KIT.rr`, easing helpers
  `KIT.prog/ease/out/back/fade/lerp`, colours `KIT.C` (teal #007080, orange #FF8A1F, status colours).
- Images: `shared/assets/logo-full.png` (real logo), `shared/assets/icon.png`, vehicles
  `shared/assets/vehicles/<type>-<colour>.png` (sedan, suv, pickup, truck, bus, motorcycle, excavator, boat,
  bicycle…), map car icons `shared/assets/car-moving@2x.png` etc. **Never use `docs/promo/source/logo.png`
  (old logo).** You may build your own art (flat illustrations) with canvas.
- Demo data only (names like "LEA-4521 Hilux", "Civic 19", "Corolla 22", "TRK-07 Hino", "Ahmed Traders";
  phone numbers as 03XX-XXXXXXX). No real people, no other companies' names or logos (no WhatsApp/Google/
  Apple logos: WhatsApp = generic green chat bubble labelled "WhatsApp" in text only).

## Build
1. Test frames: `cd docs/promo/videos2/<folder> && node ../shared/render.js test promo.html 1080 1920 1,4,9,15,...`
   (16:9: `1920 1080`) → `check/t*.jpg`. LOOK at them (Read tool) for every scene; fix overlaps, cut text,
   empty areas, ugly spots. Repeat until good.
2. Music (same style the owner liked): write `cues.json` (calm_until, breaks, fx list with your scene's
   sounds, end_hit), then `python3 ../shared/music.py --dur <DUR> --cues cues.json --out music.wav`.
3. Video: `node ../shared/render.js video promo.html <W> <H> <DUR> <file>.mp4 music.wav` (frames go straight
   to ffmpeg; nothing on disk). Takes a while — run it in the background and wait.
4. Check: `ffprobe` duration; extract 8 frames across the video and look at them. Fix and re-render if needed.
5. Delete `check/` and `music.wav`. Keep `promo.html`, `cues.json`, the MP4, and a short `README.md`
   (script used + rebuild commands). Do not commit or push; touch nothing outside your folder (the shared
   folder is read-only for you).
