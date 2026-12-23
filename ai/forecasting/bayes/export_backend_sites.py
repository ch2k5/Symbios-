"""
Picks real workshops from OpenStreetMap for the backend demo and writes backend/data/osm_sites.json.

Positions, names and kinds of business are real (© OpenStreetMap contributors, ODbL).
Volumes are NOT: the backend still simulates how much oil each one produces.

Run from this folder:  python export_backend_sites.py
"""
from __future__ import annotations

import json
import math
import random
import re
import sys
from pathlib import Path

import osm_sites

HERE = Path(__file__).parent
OUT = HERE.parents[2] / "backend" / "data" / "osm_sites.json"
RAW = HERE / "data" / "osm_alger_est_raw.json"

# Same list as backend/core/places.py (demo service area)
COMMUNES = {
    "Bab Ezzouar": (36.7206, 3.1828), "Dar El Beïda": (36.7133, 3.2125), "El Harrach": (36.7167, 3.1333),
    "Oued Smar": (36.7090, 3.1660), "Baraki": (36.6666, 3.0960), "Bachdjerrah": (36.7230, 3.1130),
    "Kouba": (36.7250, 3.0850), "Birkhadem": (36.7150, 3.0500), "Rouïba": (36.7380, 3.2800),
    "Les Eucalyptus": (36.6640, 3.1480),
}
MAX_KM = 2.5

# research prototype type -> backend Site.type
TO_BACKEND = {"vidange": "oil_change", "mecanicien": "mechanic", "station_service": "service_station",
              "concessionnaire": "dealership", "poids_lourds": "heavy_vehicle", "parc_roulant": "fleet",
              "atelier_motos": "motorcycle", "tolier": "body_shop", "specialiste": "other"}
# how many of each in the demo (38 oil sites, like the fictional demo)
QUOTA = {"oil_change": 11, "mechanic": 9, "service_station": 7, "dealership": 5, "motorcycle": 2, "body_shop": 2, "other": 2}
WASHES = 4
CAPACITY = {"oil_change": 240, "mechanic": 200, "service_station": 400, "dealership": 500, "heavy_vehicle": 600,
            "fleet": 400, "motorcycle": 60, "body_shop": 60, "other": 120, "car_wash": 600}
# SIMULATED true litres per open day (same values as backend rules.TYPICAL_LITRES, washes as in core/demo.py)
DAILY = {"oil_change": 26, "mechanic": 10, "service_station": 16, "dealership": 22, "heavy_vehicle": 28, "fleet": 18,
         "motorcycle": 4, "body_shop": 2, "other": 5, "car_wash": 55}
PREFIX = {"oil_change": "Vidange", "mechanic": "Mécanique", "service_station": "Station", "dealership": "Auto",
          "motorcycle": "Motos", "body_shop": "Tôlerie", "other": "Atelier", "car_wash": "Lavage"}


def km(a, b):
    la1, lo1, la2, lo2 = map(math.radians, (*a, *b))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 6371 * 2 * math.asin(math.sqrt(h))


def nearest(lat, lon):
    name, d = min(((c, km((lat, lon), p)) for c, p in COMMUNES.items()), key=lambda x: x[1])
    return name if d <= MAX_KM else None


def candidates():
    raw = json.load(open(RAW, encoding="utf-8"))
    import numpy as np
    rng = np.random.default_rng(0)
    out = []
    for e in raw["elements"]:
        tags = e.get("tags", {})
        lat = e.get("lat", e.get("center", {}).get("lat"))
        lon = e.get("lon", e.get("center", {}).get("lon"))
        commune = nearest(lat, lon)
        if commune is None:
            continue
        if tags.get("amenity") == "car_wash":
            kind, source = "car_wash", "tag amenity=car_wash"
        else:
            proto, source = osm_sites.classify(tags, rng)
            if proto is None:
                continue
            kind = TO_BACKEND[proto]
        name = re.sub(r"\s+", " ", (tags.get("name") or "").strip())
        out.append(dict(osm_id=f"{e['type']}/{e['id']}", osm_name=name, kind=kind, source=source,
                        lat=round(lat, 5), lng=round(lon, 5), commune=commune))
    return out


def pick(cands, seed=7):
    rnd = random.Random(seed)
    rnd.shuffle(cands)
    # named sites and sites typed from their name first, then spread over communes (round robin)
    cands.sort(key=lambda c: (not c["osm_name"], c["source"].startswith("random")))
    chosen, short = [], 0
    for kind, n in [*QUOTA.items(), ("car_wash", WASHES)]:
        pool = [c for c in cands if c["kind"] == kind]
        by_commune = {}
        for c in pool:
            by_commune.setdefault(c["commune"], []).append(c)
        got = []
        while len(got) < n and any(by_commune.values()):
            for com in list(by_commune):
                if by_commune[com] and len(got) < n:
                    got.append(by_commune[com].pop(0))
        chosen += got
        if kind != "car_wash":
            short += n - len(got)
    # seed_demo expects exactly sum(QUOTA) oil sites followed by WASHES washes: fill a short kind with mechanics
    used = {c["osm_id"] for c in chosen}
    spare = [c for c in cands if c["kind"] == "mechanic" and c["osm_id"] not in used][:short]
    n_oil = sum(QUOTA.values()) - short
    return chosen[:n_oil] + spare + chosen[n_oil:]


def main():
    cands = candidates()
    chosen = pick(cands)
    rnd = random.Random(11)
    rows, counter = [], {}
    for c in chosen:
        k = c["kind"]
        counter[k, c["commune"]] = counter.get((k, c["commune"]), 0) + 1
        name = c["osm_name"] or f"{PREFIX[k]} {c['commune']} {counter[k, c['commune']]}"
        rows.append({
            "name": name[:80], "type": k, "waste": "oily_water" if k == "car_wash" else "oil",
            "capacity": CAPACITY[k], "daily": round(DAILY[k] * rnd.uniform(0.7, 1.3), 1),
            "commune": c["commune"], "lat": c["lat"], "lng": c["lng"],
            "osm_id": c["osm_id"], "type_source": c["source"],
        })
    OUT.write_text(json.dumps({
        "source": "© OpenStreetMap contributors (ODbL). Positions, names and kinds are real; volumes are simulated.",
        "sites": rows}, ensure_ascii=False, indent=1), encoding="utf-8")
    sys.stdout.reconfigure(encoding="utf-8")
    print(f"{len(cands)} candidates in the demo communes -> {len(rows)} sites written to {OUT}")
    from collections import Counter
    print(Counter(r["type"] for r in rows))
    print(Counter(r["commune"] for r in rows))


if __name__ == "__main__":
    main()
