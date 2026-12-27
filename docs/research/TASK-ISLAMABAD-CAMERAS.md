# Task: find Islamabad Safe City cameras (Mapillary + KartaView)

You are a Claude Code session working for the owner of XMart Track (a vehicle-tracking app in Pakistan).
Goal: one accurate data file with the location of every **Islamabad Safe City (police) camera** that can be seen in
free street-photo services. The same job was already done for Lahore (112 places); repeat it for Islamabad.
Reply to the owner in **Roman Urdu** (not Hindi script). Work fast: use several agents in parallel (plan below).

## 1. What to deliver (required output)

1. `islamabad-safe-city-cameras.csv` with exactly these columns:
   `no,status,lat,lon,cameras_seen,photo_date,source,photo_id,photo_link`
   - one row per camera **place** (cameras within 40 m joined into one row), `status` = `safe_city`
   - `source` = `mapillary`, `kartaview` or `kartaview+mapillary`
2. `ISLAMABAD-SAFE-CITY-CAMERAS.md` - the same list as a table with photo and Google Maps links, plus a short note on
   coverage (which roads had photos and which did not).
3. `unsure.csv` - places you could not decide, with photo links, for the owner to check.
4. A map picture (PNG) of the places is welcome but optional.

Step 6 below writes files 1-3 automatically from your review. Give the owner the files at the end
(send them as files / put them in your working folder) so they can pass them back to the main XMart session.

## 2. Area

Islamabad box: **south 33.45, north 33.80, west 72.80, east 73.30**  -> argument `33.45,33.80,72.80,73.30`
(covers all sectors A-I incl. B-17, D-12, airport, Golra, Bhara Kahu, Blue Area, Zero Point, Faizabad, DHA, Bahria Town,
Gulberg Greens, Srinagar Highway, Kashmir Highway, Islamabad Expressway).
Part of Rawalpindi is inside this box; keep those too (Rawalpindi also has Punjab Safe City cameras) and write
"Rawalpindi" in your notes for them.

## 3. Setup the owner must do (ask for these at the start, all at once)

Network hosts to allow in the cloud environment (the owner will approve them):
- `graph.mapillary.com` (Mapillary API)
- the Mapillary image host - it looks like `scontent-xxx.xx.fbcdn.net`; run step 2 once and ask for the exact host
  name the proxy refuses (in Lahore it was `scontent-iad3-1.xx.fbcdn.net`; Islamabad may use another)
- `api.kartaview.org` and `cdn.kartaview.org` (KartaView, no key needed)
- `github.com` / `objects.githubusercontent.com` / `release-assets.githubusercontent.com` (AI model download; usually already allowed)
- optional for a map picture: `tiles.openfreemap.org`
Mapillary token: ask for it with the secure credential form for host `graph.mapillary.com`
(header `Authorization`, prefix `OAuth`). **Never ask the owner to paste a key in chat.**

Python packages: `pip install pillow mapbox-vector-tile torch torchvision ultralytics git+https://github.com/ultralytics/CLIP.git`
(use a venv; CPU torch is fine). Put the scripts from section 8 in a folder, e.g. `tools/`, and run each
script from an empty work folder: `python3 -I tools/<script>.py ...`.

## 4. How a Safe City camera looks (the owner's own rules from Lahore - follow them)

**Safe City (S):**
- a gantry / arm over a road or signal chowk with several cameras;
- a street pole with a camera and a **grey/white box on the pole**, often with a painted number like
  "6263 / 15" or "3137 / 15", sometimes with a **solar plate**;
- at small chowks: **one 360° dome camera on an arm + the box** = Safe City;
- cameras on flyover pillars/gantries at big chowks in the same style.
**Not Safe City (N):** a single camera on a shop, bank, petrol pump, house, office, embassy, hotel or society gate
(no box, no solar), and every wrong hit (transformer, AC unit, lamp, sign, bus logo, mirror, bird, person).
**Unsure (U):** could be Safe City but the photo is too small/blurred.

Islamabad has its own system (ICT Safe City, built 2016) - poles may look a little different from Lahore's.
**Before the big review**, show the owner 4-6 clear example photos (links + what you think) and ask:
"kya yeh Islamabad Safe City cameras hain?" Then use their answer as the rule.
In Lahore only about 1 in 15 AI hits was a real Safe City camera, so check every hit by eye.

## 5. Plan with parallel agents (fastest way)

Start these at the same time (background agents), each in its own work folder:
- **Agent A - Mapillary:** steps 1 and 2 (`mly/` folder). Small and fast (minutes).
- **Agent B - KartaView download:** step 3 (`kv/` folder). Downloads ~1 MB per photo.
- **Agents C1 + C2 - KartaView AI:** start as soon as photos begin arriving, in the same `kv/` folder:
  `4_kartaview_detect.py 0 2` and `4_kartaview_detect.py 1 2` (each takes half). Re-run them after the download
  ends to catch the last photos (already done photos are skipped).
- **Reviewers R1..R3:** after step 5 made the contact sheets, split `sheets/` in 3 parts; each reviewer opens every
  sheet with the Read tool, and writes `review_<n>.json` = {"<place id>": "S"|"N"|"U"}.
  Merge them into `review.json`. You (the main session) then double-check every S and U place again at higher zoom.
Then run step 6 and hand over the files.

Merging the two sources: copy `mly_photos.json` + `crops/` from the Mapillary folder into the KartaView folder
before step 5, so one `places.json` and one set of sheets covers both.

## 6. Steps (scripts in section 8)

| Step | Command (from the work folder) | Output |
|---|---|---|
| 1 | `python3 -I tools/1_mapillary_cameras.py 33.45,33.80,72.80,73.30` | `mly_cams.json` (all CCTV Mapillary's AI found) |
| 2 | `python3 -I tools/2_mapillary_photos.py` | `mly_photos.json`, `crops/` (2 photos per camera, red box) |
| 3 | `python3 -I tools/3_kartaview_download.py 33.45,33.80,72.80,73.30` | `kv_photos.json`, `kv_img/` |
| 4 | `python3 -I tools/4_kartaview_detect.py 0 2` (+ `1 2`) | `kv_det_0.json`, `kv_det_1.json` |
| 5 | `python3 -I tools/5_review_sheets.py` | `places.json`, `sheets/sheet_NNN.jpg` |
| - | look at every sheet, write `review.json` | `{"M123": "S", "K456-78": "N", ...}` |
| 6 | `python3 -I tools/6_final_list.py Islamabad` | the 3 output files |

Notes:
- Step 1 prints "RE-RUN" if some map tiles failed - run it again until there are no failures.
- Lahore numbers for planning: Mapillary 212 CCTV hits; KartaView 68 drives, ~7,000 photos checked, AI ~0.5 s per photo.
- KartaView photo IDs are the file names in `kv_img/`; place ids are `M<mapillary feature id>` or
  `K<drive id>-<frame number>`.
- Mapillary features of the same camera can repeat in several photos; step 6 joins anything within 40 m.

## 7. Rules

- Use only these open sources (Mapillary and KartaView photos are CC BY-SA). Do **not** scrape Google Maps / Street View,
  Waze or other apps - their terms forbid it.
- Do not paste or ask for any key, token or password in chat.
- Keep the owner's personal details out of any outside request.
- Be honest about coverage: say which areas had no photos; do not guess camera places.

## 8. Scripts

Copy each block into `tools/<file name>` exactly.

### common.py

```python
"""Shared helpers. Run every script from an empty work folder:  python3 -I <path>/script.py ..."""
import json, time, urllib.request, math
def get_json(url, tries=3, timeout=40):
    for a in range(tries):
        try:
            with urllib.request.urlopen(url, timeout=timeout) as r: return json.load(r)
        except Exception as e:
            err = e; time.sleep(2 + 2*a)
    raise err
def bbox_arg(s):
    s, n, w, e = map(float, s.split(','))   # south,north,west,east  (lat,lat,lon,lon)
    return s, n, w, e
def meters(a_lat, a_lon, b_lat, b_lon):
    dy = (a_lat-b_lat)*111320; dx = (a_lon-b_lon)*111320*math.cos(math.radians(a_lat))
    return math.hypot(dx, dy)
```

### 1_mapillary_cameras.py

```python
"""Step 1 (Mapillary): every CCTV camera Mapillary's AI found in the box.
Needs graph.mapillary.com allowed + the Mapillary token saved for that host (the network proxy adds it).
usage: python3 -I 1_mapillary_cameras.py S,N,W,E   -> mly_cams.json"""
import sys, json, urllib.parse
from concurrent.futures import ThreadPoolExecutor
import os as _o, sys as _s; _s.path.insert(0, _o.path.dirname(_o.path.abspath(__file__)))
from common import get_json, bbox_arg
S, N, W, E = bbox_arg(sys.argv[1]); step = 0.025
tiles = [(W+i*step, S+j*step) for j in range(int((N-S)/step)+1) for i in range(int((E-W)/step)+1)]
def tile(t):
    lon, lat = t
    q = urllib.parse.urlencode({"fields": "id,object_value,geometry,last_seen_at",
        "bbox": f"{lon:.4f},{lat:.4f},{lon+step:.4f},{lat+step:.4f}", "limit": 2000,
        "object_values": "object--cctv-camera"})
    try: return get_json("https://graph.mapillary.com/map_features?"+q).get("data", [])
    except Exception as e: print("tile failed", t, e, flush=True); return None
out = {}; failed = []
with ThreadPoolExecutor(12) as ex:
    for t, res in zip(tiles, ex.map(tile, tiles)):
        if res is None: failed.append(t); continue
        for f in res: out[f["id"]] = f
print("tiles", len(tiles), "failed", len(failed), "cameras", len(out))
if failed: print("RE-RUN: some tiles failed; results are incomplete")
json.dump(list(out.values()), open("mly_cams.json", "w"))
```

### 2_mapillary_photos.py

```python
"""Step 2 (Mapillary): for each camera, download up to 2 photos and draw a red box on the camera.
Needs graph.mapillary.com + the image host (scontent-*.xx.fbcdn.net; the exact name shows in errors).
pip install mapbox-vector-tile pillow
usage: python3 -I 2_mapillary_photos.py   (reads mly_cams.json) -> mly_photos.json, crops/mly_<feature>_<k>.jpg"""
import json, os, base64, urllib.request, io
from concurrent.futures import ThreadPoolExecutor
import mapbox_vector_tile as mvt
from PIL import Image, ImageDraw
import os as _o, sys as _s; _s.path.insert(0, _o.path.dirname(_o.path.abspath(__file__)))
from common import get_json
os.makedirs("crops", exist_ok=True)
def bbox(g):
    t = mvt.decode(base64.b64decode(g))
    for layer in t.values():
        ext = layer.get("extent", 4096)
        for f in layer["features"]:
            pts = []
            def walk(x):
                if isinstance(x[0], (int, float)): pts.append(x)
                else: [walk(y) for y in x]
            walk(f["geometry"]["coordinates"])
            xs = [p[0]/ext for p in pts]; ys = [1-p[1]/ext for p in pts]   # y is flipped
            return [min(xs), min(ys), max(xs), max(ys)]
def one(f):
    r = dict(id=f["id"], lon=f["geometry"]["coordinates"][0], lat=f["geometry"]["coordinates"][1],
             last_seen=str(f.get("last_seen_at", ""))[:10], photos=[])
    try:
        ims = get_json(f"https://graph.mapillary.com/{f['id']}?fields=images")["images"]["data"]
        for k, im in enumerate(ims[:2]):
            x = get_json(f"https://graph.mapillary.com/{im['id']}?fields=thumb_1024_url,captured_at,detections.value,detections.geometry")
            bbs = [bbox(d["geometry"]) for d in x.get("detections", {}).get("data", []) if "cctv" in d.get("value", "")]
            p = f"crops/mly_{f['id']}_{k}.jpg"
            if not os.path.exists(p):
                img = Image.open(io.BytesIO(urllib.request.urlopen(x["thumb_1024_url"], timeout=60).read())).convert("RGB")
                d = ImageDraw.Draw(img); W, H = img.size
                for b in bbs:
                    if b: d.rectangle([b[0]*W-8, b[1]*H-8, b[2]*W+8, b[3]*H+8], outline="red", width=4)
                img.save(p, quality=85)
            ts = x.get("captured_at")
            date = __import__("datetime").datetime.utcfromtimestamp(ts/1000).strftime("%Y-%m-%d") if isinstance(ts, (int, float)) else str(ts)[:10]
            r["photos"].append(dict(img=im["id"], date=date, file=p))
    except Exception as e: r["err"] = str(e)
    return r
cams = json.load(open("mly_cams.json"))
with ThreadPoolExecutor(10) as ex: rows = list(ex.map(one, cams))
json.dump(rows, open("mly_photos.json", "w"))
print("cameras", len(rows), "with photos", sum(1 for r in rows if r["photos"]), "errors", sum("err" in r for r in rows))
```

### 3_kartaview_download.py

```python
"""Step 3 (KartaView): find every KartaView drive in the box and download every 2nd photo (4K).
Needs api.kartaview.org + cdn.kartaview.org allowed (no key needed).
usage: python3 -I 3_kartaview_download.py S,N,W,E  -> kv_photos.json, kv_img/<id>.jpg   (about 1 MB per photo)"""
import sys, json, os, urllib.request, time
from concurrent.futures import ThreadPoolExecutor
import os as _o, sys as _s; _s.path.insert(0, _o.path.dirname(_o.path.abspath(__file__)))
from common import get_json, bbox_arg
S, N, W, E = bbox_arg(sys.argv[1]); os.makedirs("kv_img", exist_ok=True)
pts = [(S+i*0.007, W+j*0.008) for i in range(int((N-S)/0.007)+1) for j in range(int((E-W)/0.008)+1)]
def scan(p):
    try: d = get_json(f"https://api.kartaview.org/2.0/photo/?lat={p[0]:.4f}&lng={p[1]:.4f}&radius=500&itemsPerPage=100")
    except Exception: return None
    return {x["sequenceId"] for x in d.get("result", {}).get("data", [])}
seqs = set(); bad = 0
with ThreadPoolExecutor(12) as ex:
    for s in ex.map(scan, pts):
        if s is None: bad += 1
        else: seqs |= s
print("scan points", len(pts), "failed", bad, "drives", len(seqs), flush=True)
def photos(s):
    ph = []; page = 1
    while True:
        d = get_json(f"https://api.kartaview.org/2.0/photo/?sequenceId={s}&page={page}&itemsPerPage=150").get("result", {})
        ph += d.get("data", [])
        if not d.get("hasMoreData"): break
        page += 1
    ph = [x for x in ph if S <= float(x["lat"]) <= N and W <= float(x["lng"]) <= E]
    ph.sort(key=lambda x: int(x["sequenceIndex"]))
    return ph[::2]
allp = []
with ThreadPoolExecutor(6) as ex:
    for ph in ex.map(photos, sorted(seqs)): allp += ph
keep = ("id", "sequenceId", "sequenceIndex", "lat", "lng", "heading", "shotDate", "imageProcUrl")
json.dump([{k: x.get(k) for k in keep} for x in allp], open("kv_photos.json", "w"))
print("photos to check", len(allp), flush=True)
def dl(x):
    p = f"kv_img/{x['id']}.jpg"
    if os.path.exists(p): return 1
    for a in range(3):
        try: urllib.request.urlretrieve(x["imageProcUrl"], p); return 1
        except Exception: time.sleep(2)
    return 0
with ThreadPoolExecutor(8) as ex: ok = sum(ex.map(dl, allp))
print("downloaded", ok, "of", len(allp))
```

### 4_kartaview_detect.py

```python
"""Step 4 (KartaView): open AI model (YOLOE, text prompts) marks possible cameras. ~0.5 s per photo on 4 CPUs.
pip install torch torchvision ultralytics pillow git+https://github.com/ultralytics/CLIP.git
(first run downloads yoloe-11s-seg.pt and mobileclip_blt.ts from github.com)
Safe to run again: skips photos already done. Can run while step 3 is still downloading.
usage: python3 -I 4_kartaview_detect.py [part] [parts]   e.g. "0 2" and "1 2" in two processes -> kv_det_<part>.json"""
import sys, json, os, glob, time
from ultralytics import YOLOE
from PIL import Image
part, parts = (int(sys.argv[1]), int(sys.argv[2])) if len(sys.argv) > 2 else (0, 1)
names = ["cctv camera", "surveillance camera", "dome camera", "solar panel", "electrical box on pole"]
m = YOLOE("yoloe-11s-seg.pt"); m.set_classes(names, m.get_text_pe(names))
outf = f"kv_det_{part}.json"; out = json.load(open(outf)) if os.path.exists(outf) else {}
files = [f for i, f in enumerate(sorted(glob.glob("kv_img/*.jpg"))) if i % parts == part]
t = time.time()
for n, f in enumerate(files):
    k = os.path.basename(f)
    if k in out: continue
    try: im = Image.open(f).convert("RGB")
    except Exception: continue          # still downloading
    w, h = im.size; top = im.crop((0, 0, w, int(h*0.6)))    # cameras are in the upper part
    dets = []
    for ox, tl in ((0, top.crop((0, 0, w//2+200, top.height))), (w//2-200, top.crop((w//2-200, 0, w, top.height)))):
        r = m.predict(tl, imgsz=1280, conf=0.10, verbose=False)[0]
        for b, c, s in zip(r.boxes.xyxy.tolist(), r.boxes.cls.tolist(), r.boxes.conf.tolist()):
            dets.append([names[int(c)], round(s, 3), [round(b[0]+ox), round(b[1]), round(b[2]+ox), round(b[3])]])
    out[k] = dets
    if n % 20 == 0: json.dump(out, open(outf, "w")); print(n, len(files), round(time.time()-t), flush=True)
json.dump(out, open(outf, "w")); print("done", len(out))
```

### 5_review_sheets.py

```python
"""Step 5: make contact sheets for checking by eye (9 tiles per sheet, each tile has a place id).
KartaView hits are grouped: same drive, frames <= 6 apart = one place; the 2 best frames are zoomed.
usage: python3 -I 5_review_sheets.py  -> places.json, sheets/sheet_NNN.jpg
Then look at every sheet and write review.json: {"<place id>": "S" | "N" | "U", ...}"""
import json, os, glob
from PIL import Image, ImageDraw
os.makedirs("sheets", exist_ok=True)
CAM = {"cctv camera", "dome camera", "surveillance camera", "solar panel"}
places = []; tiles = []
def label(t, txt):
    d = ImageDraw.Draw(t); d.rectangle([0, 0, 8*len(txt)+10, 22], fill="yellow"); d.text((5, 5), txt, fill="black")
if os.path.exists("mly_photos.json"):
    for r in json.load(open("mly_photos.json")):
        if not r["photos"]: continue
        pid = f"M{r['id']}"
        places.append(dict(place=pid, source="mapillary", lat=r["lat"], lon=r["lon"], date=r["photos"][0]["date"],
                           photo=r["photos"][0]["img"], n=1))
        for ph in r["photos"]:
            t = Image.open(ph["file"]).convert("RGB"); t.thumbnail((588, 420)); c = Image.new("RGB", (588, 420), "white")
            c.paste(t, (0, 0)); label(c, pid); tiles.append(c)
det = {}
for f in glob.glob("kv_det_*.json"): det.update(json.load(open(f)))
if det:
    P = {str(x["id"])+".jpg": x for x in json.load(open("kv_photos.json"))}
    hits = sorted([k for k, v in det.items() if k in P and any(x[0] in CAM for x in v)],
                  key=lambda k: (str(P[k]["sequenceId"]), int(P[k]["sequenceIndex"])))
    groups = []; last = None
    for k in hits:
        key = (str(P[k]["sequenceId"]), int(P[k]["sequenceIndex"]))
        if not last or key[0] != last[0] or key[1]-last[1] > 6: groups.append([])
        groups[-1].append(k); last = key
    for g in groups:
        best = lambda k: max(x[1] for x in det[k] if x[0] in CAM)
        top2 = sorted(g, key=lambda k: -best(k))[:2]; x = P[top2[0]]
        pid = f"K{x['sequenceId']}-{x['sequenceIndex']}"
        places.append(dict(place=pid, source="kartaview", lat=float(x["lat"]), lon=float(x["lng"]),
                           date=str(x["shotDate"])[:10], photo=x["id"], n=len(g)))
        for k in top2:
            im = Image.open("kv_img/"+k).convert("RGB"); W, H = im.size
            b = max([d for d in det[k] if d[0] in CAM], key=lambda d: d[1])[2]
            cx, cy = (b[0]+b[2])/2, (b[1]+b[3])/2; s = 420
            x0 = max(0, min(W-s*1.4, cx-s*0.7)); y0 = max(0, min(H-s, cy-s*0.4))
            ImageDraw.Draw(im).rectangle(b, outline="red", width=5)
            c = im.crop((int(x0), int(y0), int(x0+s*1.4), int(y0+s))).resize((588, 420)); label(c, pid); tiles.append(c)
json.dump(places, open("places.json", "w"))
for i in range(0, len(tiles), 9):
    S = Image.new("RGB", (588*3, 420*3), "white")
    for n, t in enumerate(tiles[i:i+9]): S.paste(t, ((n % 3)*588, (n//3)*420))
    S.save(f"sheets/sheet_{i//9:03d}.jpg", quality=82)
print("places", len(places), "sheets", (len(tiles)+8)//9)
```

### 6_final_list.py

```python
"""Step 6: final file. Keeps places marked S in review.json, joins places within 40 m, writes the CSV + a markdown table.
usage: python3 -I 6_final_list.py <City>   -> <city>-safe-city-cameras.csv, <CITY>-SAFE-CITY-CAMERAS.md, unsure.csv"""
import sys, json, csv
import os as _o, sys as _s; _s.path.insert(0, _o.path.dirname(_o.path.abspath(__file__)))
from common import meters
city = sys.argv[1]; places = {p["place"]: p for p in json.load(open("places.json"))}
rev = json.load(open("review.json"))
def link(p):
    return (f"https://www.mapillary.com/app/?pKey={p['photo']}&focus=photo" if p["source"] == "mapillary"
            else f"https://kartaview.org/details/{p['place'][1:].split('-')[0]}/{p['place'].split('-')[1]}")
S = sorted([places[k] for k, v in rev.items() if v == "S" and k in places], key=lambda p: -p["lat"]); sites = []
for p in S:
    for s in sites:
        if meters(s["lat"], s["lon"], p["lat"], p["lon"]) < 40: s["n"] += 1; s["sources"].add(p["source"]); break
    else: sites.append(dict(p, n=1, sources={p["source"]}))
cols = ["no", "status", "lat", "lon", "cameras_seen", "photo_date", "source", "photo_id", "photo_link"]
with open(f"{city.lower()}-safe-city-cameras.csv", "w", newline="") as f:
    w = csv.writer(f); w.writerow(cols)
    for n, s in enumerate(sites, 1):
        w.writerow([n, "safe_city", f"{s['lat']:.6f}", f"{s['lon']:.6f}", s["n"], s["date"], "+".join(sorted(s["sources"])), s["photo"], link(s)])
with open("unsure.csv", "w", newline="") as f:
    w = csv.writer(f); w.writerow(["place", "lat", "lon", "photo_date", "source", "photo_link"])
    for k, v in rev.items():
        if v == "U" and k in places:
            p = places[k]; w.writerow([k, f"{p['lat']:.6f}", f"{p['lon']:.6f}", p["date"], p["source"], link(p)])
md = [f"# {city} Safe City cameras", "", f"{len(sites)} places (from {len(S)} checked photos). Sources: Mapillary and KartaView street photos (CC BY-SA).", "",
      "| # | Lat, Lon | Cameras seen | Photo date | Source | Photo | Map |", "|---|---|---|---|---|---|---|"]
for n, s in enumerate(sites, 1):
    md.append(f"| {n} | {s['lat']:.5f}, {s['lon']:.5f} | {s['n']} | {s['date']} | {'+'.join(sorted(s['sources']))} | [photo]({link(s)}) | [map](https://maps.google.com/?q={s['lat']:.6f},{s['lon']:.6f}) |")
open(f"{city.upper()}-SAFE-CITY-CAMERAS.md", "w").write("\n".join(md)+"\n")
print("safe city places", len(sites), "unsure", sum(v == "U" for v in rev.values()))
```
