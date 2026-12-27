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
