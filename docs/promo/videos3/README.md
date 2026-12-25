# XMart Track promo videos 11 and 12

Scripts and research: `SCRIPTS.md`. Both use the shared kit in `../videos2/shared/` (real logo, end card with
xmarttrack.com, store badges and "A project of XMart Group of Companies").

| # | Folder / file | Format | Length | Language |
|---|---------------|--------|--------|----------|
| 11 | `11-bas-bohat-ho-gaya/XMart-11-Bas-Bohat-Ho-Gaya.mp4` | 1080x1920 reel | 54 s | Roman Urdu |
| 12 | `12-launch-jan-2027/XMart-12-Launch-January-2027.mp4` | 1080x1920 reel | 48 s | English + one Roman Urdu line |

Rebuild (inside the video's folder):

    python3 ../../videos2/shared/music.py --dur 54 --cues cues.json --out music.wav      # 48 for video 12
    node ../../videos2/shared/render.js video promo.html 1080 1920 54 <file>.mp4 music.wav

The old app in video 11 is made up ("Old Tracker", grey, no brand); no real company is shown. Imran is a story character.
