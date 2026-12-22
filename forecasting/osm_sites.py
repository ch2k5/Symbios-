"""
Real site locations from OpenStreetMap (© OpenStreetMap contributors, ODbL licence).

Google Maps is NOT used: its terms forbid scraping and storing its data. OSM is open.

Input : data/osm_<city>_raw.json (an Overpass API export of car repair shops, fuel stations,
        car dealers, car washes and motorcycle repair shops; see fetch_query() below)
Output: data/sites_<city>.csv with one row per site, its coordinates and an assigned site type.

Site types come from the OSM tag and from keywords in the name (French and Arabic).
Unnamed repair shops get a random type in proportion to the expected mix. Every row records
how its type was decided (`type_source`), so the guesses can be checked and corrected by hand.

Run:  python osm_sites.py alger
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

import numpy as np
import pandas as pd

DATA = Path(__file__).parent / "data"

BBOXES = {"alger": "36.68,2.95,36.80,3.15", "blida": "36.43,2.76,36.52,2.90"}


def fetch_query(bbox: str) -> str:
    """Overpass QL used to create the raw file (send it to https://overpass-api.de/api/interpreter)."""
    tags = ['"shop"="car_repair"', '"craft"="car_repair"', '"amenity"="fuel"', '"shop"="car"',
            '"amenity"="car_wash"', '"shop"="motorcycle_repair"', '"shop"="truck_repair"']
    return "[out:json][timeout:60];(" + "".join(f"nwr[{t}]({bbox});" for t in tags) + ");out center tags;"


# Keyword rules, checked in this order (first match wins)
RULES = [
    ("vidange",       r"vidange|graiss|gerésage|lubrif|تشحيم|تغيير الزيت"),
    ("poids_lourds",  r"poids lourd|camion|truck|bus\b|شاحن"),
    ("atelier_motos", r"\bmoto"),
    ("tolier",        r"t[oô]l|carross|peinture|pare-?choc|carénage|صفاح|طلاء|دهن"),
    ("specialiste",   r"vulcani|pneu|عجلات|pare-?brise|vitrage|glass|clim|radiat|[ée]lectric|cardan|"
                      r"parall[ée]lisme|suspension|gpl|sirghaz|ghaz|frein|frain|scanner|زونكة"),
    ("concessionnaire", r"renault|hyundai|citro[eë]n|peugeot|fiat|ford|volkswagen|sovac|socad|motrio|"
                        r"موتريو|رينو|toyota|kia|nissan|chevrolet|agent agr|agréé|dacia|skoda|seat\b|suzuki"),
]


def classify(tags: dict, rng: np.random.Generator) -> tuple[str | None, str]:
    name = (tags.get("name") or tags.get("name:fr") or tags.get("name:ar") or "").lower()
    shop, craft, amenity = tags.get("shop"), tags.get("craft"), tags.get("amenity")
    if amenity == "car_wash":
        return None, "excluded: car wash (oily water, separate waste stream)"
    if amenity == "fuel":
        return "station_service", "tag amenity=fuel"
    if shop == "motorcycle_repair":
        return "atelier_motos", "tag"
    if shop == "truck_repair":
        return "poids_lourds", "tag"
    if shop == "car":
        return "concessionnaire", "tag shop=car"
    if shop == "car_repair" or craft == "car_repair":
        for site_type, pattern in RULES:
            if name and re.search(pattern, name):
                return site_type, f"name keyword ({site_type})"
        # general garage: vidange or general mechanic, in the expected 32:24 proportion
        return ("vidange" if rng.random() < 32 / 56 else "mecanicien"), "random (general garage)"
    return None, "excluded: other tag"


def build(city: str, seed: int = 0) -> pd.DataFrame:
    raw = json.load(open(DATA / f"osm_{city}_raw.json", encoding="utf-8"))
    rng = np.random.default_rng(seed)
    rows = []
    for e in raw["elements"]:
        tags = e.get("tags", {})
        lat = e.get("lat", e.get("center", {}).get("lat"))
        lon = e.get("lon", e.get("center", {}).get("lon"))
        site_type, source = classify(tags, rng)
        rows.append(dict(osm_id=f"{e['type']}/{e['id']}", name=tags.get("name", ""), lat=lat, lon=lon,
                         osm_tag=tags.get("shop") or tags.get("craft") or tags.get("amenity"),
                         site_type=site_type, type_source=source))
    df = pd.DataFrame(rows)
    return df


if __name__ == "__main__":
    city = sys.argv[1] if len(sys.argv) > 1 else "alger"
    df = build(city)
    sites = df[df.site_type.notna()].reset_index(drop=True)
    sites.insert(0, "site_id", range(len(sites)))
    sites.to_csv(DATA / f"sites_{city}.csv", index=False, encoding="utf-8")
    sys.stdout.reconfigure(encoding="utf-8")
    print(f"{city}: {len(df)} OSM places, {len(sites)} kept as used-oil sites")
    print(sites.site_type.value_counts().to_string())
    print("\nhow types were decided:\n", sites.type_source.str.split(" \\(").str[0].value_counts().to_string())
    print("\nexcluded:\n", df[df.site_type.isna()].type_source.value_counts().to_string())
