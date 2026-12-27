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
