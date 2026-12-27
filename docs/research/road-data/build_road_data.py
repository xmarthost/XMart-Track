#!/usr/bin/env python3
"""Build the bundled road-alert data (src/main/resources/road/) from OpenStreetMap.

Usage:
    python3 -m venv venv && venv/bin/pip install shapely
    venv/bin/python -I build_road_data.py OUT_DIR [--cache CACHE_DIR] [--repo REPO_ROOT] [--refresh]

Downloads (Overpass, cached in CACHE_DIR as JSON) the main roads, points and city boundaries for Lahore,
Islamabad + Rawalpindi and the M-2 motorway, then writes:
    roads.json.gz, points.json, cities.json, speed-limits.json, cameras-lahore.csv, cameras-motorway.csv
Data (c) OpenStreetMap contributors, ODbL.
"""
import argparse
import csv
import gzip
import json
import math
import os
import re
import shutil
import sys
import time
import urllib.parse
import urllib.request
from collections import Counter, defaultdict

from shapely.geometry import LineString, Point, Polygon, MultiPolygon
from shapely.ops import polygonize, unary_union

CHECKED = "2026-12-27"
OVERPASS = ["https://overpass.kumi.systems/api/interpreter", "https://overpass-api.de/api/interpreter"]

# (south, north, west, east)
LAHORE = (31.25, 31.75, 73.95, 74.60)
ISB = (33.45, 33.80, 72.80, 73.30)
M2_BOX = (31.40, 33.75, 72.55, 74.40)  # search box for ways with ref M-2

HW = "^(motorway|trunk|primary|secondary|tertiary)(_link)?$"
M2_REF = "(^|;) *M-?2 *($|;)"

BOUNDARIES = {  # OSM relation ids (checked 2026-12-27)
    "Lahore": ([16117666], "لاہور"),                  # Lahore District (admin_level 6) = Lahore city area
    "Islamabad": ([358002], "اسلام آباد"),             # Islamabad Capital Territory (admin_level 4)
    "Rawalpindi": ([21187806, 8295062], "راولپنڈی"),  # Rawalpindi City Tehsil + Rawalpindi Cantonment Tehsil
}

POI_FILTER = """
  node[traffic_calming~"^(bump|hump|table|cushion|yes)$"]{a};
  way[traffic_calming~"^(bump|hump|table|cushion|yes)$"]{a};
  nwr[amenity~"^(school|college|university)$"]{a};
  nwr[amenity=hospital]{a};
  node[barrier=toll_booth]{a};
  way[barrier=toll_booth]{a};
  node[railway=level_crossing]{a};
"""


def bbox(b):
    return "(%s,%s,%s,%s)" % (b[0], b[2], b[1], b[3])


def tiles(b, n):
    s, no, w, e = b
    dl, dw = (no - s) / n, (e - w) / n
    return [(s + i * dl, s + (i + 1) * dl, w + j * dw, w + (j + 1) * dw) for i in range(n) for j in range(n)]


def queries():
    q = {}
    for name, b, n in (("lahore", LAHORE, 2), ("isb", ISB, 2)):
        for k, t in enumerate(tiles(b, n)):
            q["roads-%s-%d" % (name, k)] = (
                '[out:json][timeout:300];way[highway~"%s"]%s;out body;>;out skel qt;' % (HW, bbox(t)))
        q["poi-%s" % name] = "[out:json][timeout:300];(%s);out center tags;" % POI_FILTER.format(a=bbox(b))
    m2 = ('way[highway~"^motorway"][ref~"%s"]%s->.m;node(w.m)->.mn;way(bn.mn)[highway=motorway_link]->.l1;'
          'node(w.l1)->.n1;way(bn.n1)[highway=motorway_link]->.l2;') % (M2_REF, bbox(M2_BOX))
    q["roads-m2"] = "[out:json][timeout:300];%s(.m;.l1;.l2;);out body;>;out skel qt;" % m2
    q["poi-m2"] = ('[out:json][timeout:300];way[highway~"^motorway"][ref~"%s"]%s->.m;(%s);out center tags;'
                   % (M2_REF, bbox(M2_BOX), POI_FILTER.format(a="(around.m:300)")))
    ids = ",".join(str(i) for v in BOUNDARIES.values() for i in v[0])
    q["boundaries"] = "[out:json][timeout:300];rel(id:%s);out geom;" % ids
    return q


def fetch(query, path, tries=200):
    for i in range(tries):
        url = OVERPASS[i % len(OVERPASS)]
        try:
            req = urllib.request.Request(url, data=urllib.parse.urlencode({"data": query}).encode(),
                                         headers={"User-Agent": "road-data-builder/1.0"})
            with urllib.request.urlopen(req, timeout=330) as r:
                body = r.read()
            doc = json.loads(body)
            if doc.get("remark") and "error" in doc["remark"].lower():
                raise ValueError(doc["remark"])
            with open(path, "wb") as f:
                f.write(body)
            print("  fetched %s (%d KB) from %s" % (os.path.basename(path), len(body) // 1024, url))
            return
        except Exception as e:  # 504 / 429 / reset: try the other server
            print("  retry %s: %s %s" % (os.path.basename(path), url, str(e)[:120]))
            time.sleep(min(30, 5 + i))
    sys.exit("download failed: " + path)


def load(cache, refresh):
    data = {}
    for key, q in queries().items():
        path = os.path.join(cache, key + ".json")
        if refresh or not os.path.exists(path):
            fetch(q, path)
        with open(path, encoding="utf-8") as f:
            data[key] = json.load(f)["elements"]
    return data


# ---------- helpers ----------

def inbox(lat, lon, b):
    return b[0] <= lat <= b[1] and b[2] <= lon <= b[3]


def oneway(t):
    v = t.get("oneway", "")
    if v in ("yes", "1", "true"):
        return 1
    if v == "-1" or v == "reverse":
        return -1
    if v == "no":
        return 0
    if t.get("highway") in ("motorway",) or t.get("junction") in ("roundabout", "circular"):
        return 1
    return 0


def maxspeed(t):
    v = (t.get("maxspeed") or "").strip().lower()
    m = re.match(r"^(\d+(?:\.\d+)?)\s*(mph|km/h|kmh|kph)?", v)
    if not m:
        return 0
    n = float(m.group(1))
    if m.group(2) == "mph":
        n *= 1.609344
    return int(round(n))


def dist_m(a, b):
    lat = math.radians((a[0] + b[0]) / 2)
    dx = math.radians(b[1] - a[1]) * math.cos(lat) * 6371000
    dy = math.radians(b[0] - a[0]) * 6371000
    return math.hypot(dx, dy)


def dp(points, tol):
    """Douglas-Peucker on [(lat, lon, keep)] in metres; keeps first, last and every keep=True point."""
    if len(points) < 3:
        return points
    # split at forced points
    out, start = [points[0]], 0
    for i in range(1, len(points)):
        if points[i][2] or i == len(points) - 1:
            out.extend(_dp(points[start:i + 1], tol)[1:])
            start = i
    return out


def _dp(seg, tol):
    if len(seg) < 3:
        return seg
    a, b = seg[0], seg[-1]
    lat0 = math.radians(a[0])
    k = 6371000 * math.pi / 180

    def xy(p):
        return ((p[1] - a[1]) * k * math.cos(lat0), (p[0] - a[0]) * k)
    bx, by = xy(b)
    ln = math.hypot(bx, by)
    best, idx = -1, 0
    for i in range(1, len(seg) - 1):
        px, py = xy(seg[i])
        d = abs(bx * py - by * px) / ln if ln > 0 else math.hypot(px, py)
        if d > best:
            best, idx = d, i
    if best <= tol:
        return [a, b]
    return _dp(seg[:idx + 1], tol)[:-1] + _dp(seg[idx:], tol)


# ---------- cities ----------

def build_cities(rels):
    by_id = {e["id"]: e for e in rels}
    out, shapes = [], {}
    for name, (ids, ur) in BOUNDARIES.items():
        polys = []
        for rid in ids:
            lines = [LineString([(p["lon"], p["lat"]) for p in m["geometry"]])
                     for m in by_id[rid]["members"] if m["type"] == "way" and m.get("role") in ("outer", "")]
            polys.extend(polygonize(unary_union(lines)))
        shape = unary_union(polys).buffer(0.0005).buffer(-0.0005)
        shapes[name] = shape
    # Rawalpindi must not overlap Islamabad
    shapes["Rawalpindi"] = shapes["Rawalpindi"].difference(shapes["Islamabad"])
    for name, (ids, ur) in BOUNDARIES.items():
        shape = shapes[name]
        if isinstance(shape, MultiPolygon):
            shape = max(shape.geoms, key=lambda g: g.area)
        tol = 0.0005
        simple = shape.simplify(tol)
        while len(simple.exterior.coords) > 300:
            tol *= 1.3
            simple = shape.simplify(tol)
        ring = [[round(y, 5), round(x, 5)] for x, y in simple.exterior.coords]
        out.append({"name": name, "ur": ur, "polygon": ring})
        shapes[name] = Polygon([(p[1], p[0]) for p in ring])
    return out, shapes


def city_of(lat, lon, shapes):
    p = Point(lon, lat)
    for name in ("Islamabad", "Rawalpindi", "Lahore"):
        if shapes[name].contains(p):
            return name
    if inbox(lat, lon, LAHORE):
        return "Lahore"
    if inbox(lat, lon, ISB):
        return "Rawalpindi"
    return "Motorway"


# ---------- roads ----------

def build_roads(data, tol):
    coords, ways = {}, {}
    for key, els in data.items():
        if not key.startswith("roads-"):
            continue
        for e in els:
            if e["type"] == "node":
                coords[e["id"]] = (e["lat"], e["lon"])
            elif e["type"] == "way":
                t = e.get("tags", {})
                if key == "roads-m2" or re.match(HW, t.get("highway", "")):
                    ways[e["id"]] = e
    use = Counter()
    for w in ways.values():
        nd = [n for n in w["nodes"] if n in coords]
        for n in set(nd):
            use[n] += 1
        use[nd[0]] += 1 if nd else 0
        use[nd[-1]] += 1 if nd else 0
    index, nodes, out, osm_ids = {}, [], [], []

    def idx(n):
        if n not in index:
            index[n] = len(nodes)
            lat, lon = coords[n]
            nodes.append([round(lat, 5), round(lon, 5)])
            osm_ids.append(n)
        return index[n]

    for wid in sorted(ways):
        w = ways[wid]
        t = w.get("tags", {})
        nd = [n for n in w["nodes"] if n in coords]
        if len(nd) < 2:
            continue
        if tol > 0:
            pts = [(coords[n][0], coords[n][1], use[n] > 1, n) for n in nd]
            nd = [p[3] for p in dp(pts, tol)]
        seq = []
        for n in nd:
            i = idx(n)
            if not seq or seq[-1] != i:
                seq.append(i)
        if len(seq) < 2:
            continue
        out.append({"id": wid, "n": t.get("name", ""), "e": t.get("name:en", ""), "r": t.get("ref", ""),
                    "h": t.get("highway", ""), "o": oneway(t), "ms": maxspeed(t), "nd": seq})
    return {"nodes": nodes, "ways": out}, osm_ids


# ---------- points ----------

def poi_type(t):
    if t.get("barrier") == "toll_booth":
        return "toll"
    if t.get("railway") == "level_crossing":
        return "railway"
    if t.get("amenity") in ("school", "college", "university"):
        return "school"
    if t.get("amenity") == "hospital":
        return "hospital"
    if t.get("traffic_calming") in ("bump", "hump", "table", "cushion", "yes"):
        return "breaker"
    return None


def point(pid, typ, lat, lon, city, name=None, limit=0, note=None, source="osm"):
    p = {"id": pid, "type": typ, "latitude": round(lat, 6), "longitude": round(lon, 6), "heading": -1,
         "limit": limit, "important": False, "active": True, "source": source, "city": city,
         "name": name or None, "note": note, "radius": 0, "added": 0, "addedBy": 0, "expires": 0}
    return {k: v for k, v in p.items() if v is not None}


def build_points(data, shapes, roads, osm_ids):
    pts, seen = [], set()
    # node index -> highway of the M-2 ways it is on (to tell main-road toll plazas from exit-ramp ones)
    m2hw = {}
    for w in roads["ways"]:
        if w["h"] in ("motorway", "motorway_link") and (re.search(M2_REF, w["r"]) or w["h"] == "motorway_link"):
            for i in w["nd"]:
                m2hw.setdefault(i, set()).add(w["h"])

    def m2_place(lat, lon):
        best = min(((dist_m(roads["nodes"][i], (lat, lon)), i) for i in m2hw), default=(1e9, -1))
        return "exit ramp" if "motorway" not in m2hw.get(best[1], ()) else "main road"
    for key in ("poi-m2", "poi-lahore", "poi-isb"):  # M-2 first: its toll booths get "slow" 30
        for e in data[key]:
            t = e.get("tags", {})
            typ = poi_type(t)
            if not typ:
                continue
            pid = "osm-%s%d" % ("n" if e["type"] == "node" else ("w" if e["type"] == "way" else "r"), e["id"])
            if pid in seen:
                continue
            if e["type"] == "node":
                lat, lon = e["lat"], e["lon"]
            elif "center" in e:
                lat, lon = e["center"]["lat"], e["center"]["lon"]
            else:
                continue
            seen.add(pid)
            m2 = key == "poi-m2"
            if typ == "toll" and any(q["type"] == "toll" and dist_m((q["latitude"], q["longitude"]), (lat, lon)) < 100
                                     for q in pts):
                continue  # one point per toll plaza (OSM has one node per lane)
            city = "Motorway" if (m2 and typ == "toll") else city_of(lat, lon, shapes)
            name = t.get("name:en") or t.get("name")
            pts.append(point(pid, typ, lat, lon, city, name))
            if m2 and typ == "toll" and e["type"] == "node" and not any(
                    q["type"] == "slow" and dist_m((q["latitude"], q["longitude"]), (lat, lon)) < 150 for q in pts):
                pts.append(point(pid + "-slow", "slow", lat, lon, "Motorway", name or "M-2 toll plaza", 30,
                                 "M-2 toll plaza lanes (%s): 30 km/h" % m2_place(lat, lon), "data"))
    # Salt Range descent (Kallar Kahar - Balkasar) on M-2: the M-2 node nearest the middle of the descent
    box, mid = (32.69, 32.74, 72.69, 72.76), (32.715, 72.725)
    m2nodes = set()
    for w in roads["ways"]:
        if re.search(M2_REF, w["r"]) and w["h"] == "motorway":
            m2nodes.update(w["nd"])
    cand = [(dist_m(roads["nodes"][i], mid), i) for i in m2nodes if inbox(*roads["nodes"][i], box)]
    if cand:
        d, i = min(cand)
        lat, lon = roads["nodes"][i]
        pts.append(point("osm-n%d-salt-range" % osm_ids[i], "slow", lat, lon, "Motorway", "M-2 Salt Range", 0,
                         "Salt Range: steep descent, heavy vehicles slow", "data"))
        print("  Salt Range point at %.5f,%.5f (%d m from %s, %d M-2 nodes in box)" % (lat, lon, d, mid, len(cand)))
    else:
        print("  WARNING: no M-2 node in the Salt Range box")
    return pts


# ---------- speed limits ----------

def rule(rid, road, car, heavy, priority, status, source, names=None, refs=None, highways=None, city=None,
         box=None):
    return {"id": rid, "road": road, "names": names or [], "refs": refs or [], "highways": highways or [],
            "city": city, "box": box, "car": car, "heavy": heavy, "priority": priority, "source": source,
            "status": status, "checked": CHECKED}


CITY_HW = ["trunk", "trunk_link", "primary", "primary_link", "secondary", "secondary_link", "tertiary",
           "tertiary_link"]
MW = ["motorway", "motorway_link"]


def speed_rules():
    # names: case-insensitive regexes, searched (find) in "name | name:en"; checked against the real OSM names
    # (run this script: it prints the matches per rule)
    not_kacha = r"^(?!.*\bkacha\b)"
    return [
        rule("bhara-kahu", "Murree Road at Bhara Kahu (built-up)", 30, 30, 100, "confirmed",
             "ICT notification Dec 2023 (OSM names this part Srinagar Highway N-75; the bypass is not included)",
             names=[r"^(?!.*bypass).*(murree|srinagar)", "مری روڈ", "سرینگر"], city="Islamabad", box=[33.725, 33.745, 73.15, 73.20]),
        rule("m2", "M-2 motorway (Lahore - Islamabad)", 120, 110, 60, "confirmed",
             "NHMP, restored 21-22 June 2026 (cut to 100/90 March-June 2026)", refs=["M-2", "M2"], highways=MW),
        rule("lhr-ring-road", "Lahore Ring Road", 100, 80, 50, "to confirm (owner chose the lower number)",
             "OSM + news (100 / 110 / 120; heavy 80-100)", names=[r"\bring\s*road", "رنگ روڈ"],
             refs=["L-20", "L20", "Ring Road SL3"], city="Lahore"),
        rule("lhr-canal-road", "Lahore Canal Road", 60, 40, 50, "to confirm (owner chose the lower number)",
             "PSCA 2018 (70) / PakWheels 2025 (60)",
             names=[r"^(?!.*(manhala|defen[cs]e|\bMD\b|منہالہ)).*(canal\s*(bank\s*)?r(oa)?d|neh?ar\s*r(oa)?d|نہر\s*(سڑک|روڈ))"],
             city="Lahore", highways=CITY_HW),
        rule("lhr-mall-road", "Lahore Mall Road (Shahrah-e-Quaid-e-Azam)", 60, 40, 50, "likely still valid",
             "PSCA 2018", names=[r"(?<!lower )\bmall\s*road", "مال روڈ", r"shah?ra(h)?-?\s*e-?\s*quaid"],
             city="Lahore", highways=CITY_HW),
        rule("lhr-jail-road", "Lahore Jail Road", 60, 40, 50, "likely still valid", "PSCA 2018",
             names=[not_kacha + r".*\bjail\s*road", "جیل روڈ"], city="Lahore", highways=CITY_HW),
        rule("lhr-ferozepur-road", "Lahore Ferozepur Road", 60, 40, 50, "likely still valid", "PSCA 2018",
             names=[not_kacha + r".*\bf[ie]roz(e)?pu?r(e)?\s*road", r"\bf[ie]roz(e)?pu?r(e)?\s*road\s*fly", "فیروزپور روڈ"],
             city="Lahore", highways=CITY_HW),
        rule("lhr-main-boulevard", "Lahore Main Boulevard (Gulberg)", 60, 40, 50, "likely still valid", "PSCA 2018",
             names=[r"main\s*b(ou|o|u)levard,?\s*gulberg"], city="Lahore", highways=CITY_HW),
        rule("isb-highways", "Islamabad Kashmir (Srinagar) Hwy, Islamabad Expressway, Murree Road", 80, 65, 50,
             "confirmed", "ICT notification Dec 2023",
             names=[r"kashmir\s*h(igh)?wa?y", r"srinagar", "سرینگر", r"islamabad\s*express\s*way", r"murree\s*road",
                    "مری روڈ"], city="Islamabad"),
        rule("isb-avenues", "Islamabad Jinnah, Constitution, Faisal, 7th, 9th Ave, Park Rd, Khayaban-e-Iqbal, "
             "Khayaban-e-Suhrwardy", 70, 65, 50, "confirmed", "ICT 2022 / 2023",
             names=[r"jinnah\s*av", "جناح ایونیو", r"constitution\s*av", "شارع دستور", r"faisal\s*av", "فیصل ایونیو",
                    r"\b(7th|seventh)\s*av", r"\b(9th|ninth)\s*av", r"agha\s*shahi", r"\(9th\)\s*av",
                    r"^(?!.*(lake\s*view|national)).*\bpark\s*road", "پارک روڈ",
                    r"kh[ae]?[yi]aban-?\s*e-?\s*iqbal", "خیابان اقبال", r"kh[ae]?[yi]aban-?\s*e-?\s*suh?a?rwardy"],
             city="Islamabad"),
        rule("isb-ijp-lehtrar", "Islamabad IJP Road, Lehtrar Road", 60, 60, 50, "confirmed", "ICT 2022",
             names=[r"\bijp\b", r"\bi\.\s*j\.\s*p\b", r"leh?th?rar", "لہتراڑ"], city="Islamabad"),
        rule("isb-default", "Islamabad other city roads", 60, 40, 20, "default (lower number)",
             "ICT default / Punjab 60 rule", highways=CITY_HW, city="Islamabad"),
        rule("lhr-default", "Lahore other city roads", 60, 40, 20, "default", "Punjab 60 km/h city rule",
             highways=CITY_HW, city="Lahore"),
        rule("rwp-default", "Rawalpindi city roads", 60, 40, 20, "default, to confirm", "Punjab 60 km/h city rule",
             highways=CITY_HW, city="Rawalpindi"),
        rule("lhr-bypass", "Lahore Bypass (M-2 (L), Shahdara)", 100, 80, 40, "to confirm (OSM 100, lower used)",
             "OSM maxspeed", refs=["M-2 (L)"]),
        # main carriageway only: slip roads (motorway_link) keep their OSM maxspeed / the road-type default
        rule("motorway-default", "Other motorways", 120, 110, 10, "default", "NHMP motorway limit",
             highways=["motorway"]),
    ]


def rule_matches(r, w, city, pts):
    if r["highways"] and w["h"] not in r["highways"]:
        return False
    if r["city"] and r["city"] != city:
        return False
    if r["box"] and not any(inbox(p[0], p[1], r["box"]) for p in pts):
        return False
    if not r["names"] and not r["refs"]:
        return True
    refs = [x.strip() for x in w["r"].split(";")]
    if any(x in refs for x in r["refs"]):
        return True
    text = w["n"] + " | " + w["e"]
    return any(re.search(p, text, re.I) for p in r["names"])


def check_rules(rules, roads, shapes):
    counts, names, best, nomatch = Counter(), defaultdict(Counter), Counter(), Counter()
    for w in roads["ways"]:
        mid = roads["nodes"][w["nd"][len(w["nd"]) // 2]]
        city = city_of(mid[0], mid[1], shapes)
        pts = [roads["nodes"][i] for i in w["nd"]]
        hits = [r for r in rules if rule_matches(r, w, city, pts)]
        for r in hits:
            counts[r["id"]] += 1
            names[r["id"]][(w["n"] or w["e"] or w["r"] or "?") + " [" + w["h"] + "]"] += 1
        if hits:
            best[max(hits, key=lambda r: r["priority"])["id"]] += 1
        else:
            best["(none)"] += 1
            nomatch[(w["n"] or w["e"] or w["r"]) + " [" + w["h"] + "] " + city] += 1
        # sanity: no motorway caught by a city default
        top = max(hits, key=lambda r: r["priority"]) if hits else None
        if w["h"].startswith("motorway") and top and top["id"].endswith("-default") and top["id"] != "motorway-default":
            print("  WARNING motorway caught by city default:", w["id"], w["n"])
    print("\nSpeed rules: ways matched (as winner) / matched at all")
    for r in rules:
        print("  %-18s %5d / %5d  %s" % (r["id"], best[r["id"]], counts[r["id"]],
                                          "; ".join("%s x%d" % kv for kv in names[r["id"]].most_common(8))
                                          if not r["id"].endswith("default") else ""))
    print("  %-18s %5d  %s" % ("(none)", best["(none)"], "; ".join("%s x%d" % kv for kv in nomatch.most_common(8))))
    return counts, best


# ---------- cameras ----------

CAM_HEADER = ["no", "status", "lat", "lon", "cameras_seen", "photo_date", "source", "photo_id", "photo_link"]
# Mapillary CCTV within 60 m of M-2 (docs/PLAN-AI-VOICE-ROAD-ALERTS.md A.2): 33.581486,72.87718 (Islamabad end)
# and 31.533928,74.26122 (Lahore end). The Lahore one is already row 85 of cameras-lahore.csv, so only the
# Islamabad one is written here (no duplicate alert).
MOTORWAY_CAMS = [(33.581486, 72.87718)]


def write_cameras(repo, out):
    src = os.path.join(repo, "docs", "research", "lahore-safe-city-cameras.csv")
    shutil.copyfile(src, os.path.join(out, "cameras-lahore.csv"))
    with open(os.path.join(out, "cameras-motorway.csv"), "w", newline="", encoding="utf-8") as f:
        wr = csv.writer(f)
        wr.writerow(CAM_HEADER)
        for i, (lat, lon) in enumerate(MOTORWAY_CAMS, 1):
            wr.writerow([i, "safe_city", "%.6f" % lat, "%.6f" % lon, 1, "", "mapillary", "",
                         "https://www.mapillary.com/app/?lat=%.6f&lng=%.6f&z=18" % (lat, lon)])


# ---------- main ----------

def main():
    here = os.path.dirname(os.path.abspath(__file__))
    ap = argparse.ArgumentParser()
    ap.add_argument("out")
    ap.add_argument("--cache", default=os.path.join(os.getcwd(), "osm-cache"))
    ap.add_argument("--repo", default=os.path.abspath(os.path.join(here, "..", "..", "..")))
    ap.add_argument("--refresh", action="store_true", help="download again even if cached")
    ap.add_argument("--simplify", type=float, default=-1,
                    help="Douglas-Peucker tolerance in m (default: 0, or 5 if roads.json.gz > 6 MB)")
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    os.makedirs(a.cache, exist_ok=True)
    print("Downloading / reading cache", a.cache)
    data = load(a.cache, a.refresh)

    cities, shapes = build_cities(data["boundaries"])
    with open(os.path.join(a.out, "cities.json"), "w", encoding="utf-8") as f:
        json.dump(cities, f, ensure_ascii=False, separators=(",", ":"))

    tol = max(a.simplify, 0)
    while True:
        roads, osm_ids = build_roads(data, tol)
        blob = gzip.compress(json.dumps(roads, ensure_ascii=False, separators=(",", ":")).encode("utf-8"), 9)
        if a.simplify >= 0 or tol > 0 or len(blob) < 6 * 1024 * 1024:
            break
        tol = 5
    with open(os.path.join(a.out, "roads.json.gz"), "wb") as f:
        f.write(blob)
    print("roads.json.gz: %d nodes, %d ways, %.2f MB (simplify %s m)"
          % (len(roads["nodes"]), len(roads["ways"]), len(blob) / 1048576, tol))

    pts = build_points(data, shapes, roads, osm_ids)
    with open(os.path.join(a.out, "points.json"), "w", encoding="utf-8") as f:
        f.write("[\n" + ",\n".join(json.dumps(p, ensure_ascii=False, separators=(",", ":")) for p in pts) + "\n]\n")

    rules = speed_rules()
    with open(os.path.join(a.out, "speed-limits.json"), "w", encoding="utf-8") as f:
        json.dump(rules, f, ensure_ascii=False, indent=1)
    check_rules(rules, roads, shapes)

    write_cameras(a.repo, a.out)
    print("\nPoints by type/city:")
    for k, v in sorted(Counter((p["type"], p["city"]) for p in pts).items()):
        print("  %-9s %-11s %d" % (k[0], k[1], v))


if __name__ == "__main__":
    main()
