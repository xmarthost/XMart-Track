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
