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
