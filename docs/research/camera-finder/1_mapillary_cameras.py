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
