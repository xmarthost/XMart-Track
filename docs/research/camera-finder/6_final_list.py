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
