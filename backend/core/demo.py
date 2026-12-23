"""Demo workshops. Real ones from OpenStreetMap when data/osm_sites.json exists (positions, names and kinds are
real, volumes are simulated), otherwise fictional businesses at random points.

Rebuild the real list: python ai/forecasting/bayes/export_backend_sites.py (from the project folder).
"""

import json
import random
from pathlib import Path

from .places import COMMUNES

DEPOT = ("Dépôt Oued Smar", 36.7012, 3.1745)
DELIVERY = ("Centre de réception Baraki", 36.6720, 3.1050)

# type, capacity in litres, true litres per open day
KINDS = [
    ("oil_change", 240, 27), ("mechanic", 200, 11), ("oil_change", 200, 22), ("body_shop", 60, 2.2),
    ("service_station", 400, 18), ("mechanic", 120, 8), ("heavy_vehicle", 600, 33), ("motorcycle", 60, 4),
    ("oil_change", 400, 30), ("dealership", 500, 25), ("mechanic", 200, 13), ("fleet", 400, 20),
    ("scrapyard", 200, 7), ("oil_change", 200, 18), ("agricultural", 200, 8),
]
WORDS = [
    "Zitouna", "El Amel", "Tassili", "El Baraka", "Djurdjura", "Yasmine", "El Fedjr", "Hoggar",
    "Sahel", "El Wiam", "Atlas", "Ennadjah", "Mitidja", "El Bahdja", "Chélia", "Essalam", "Numidia",
    "El Kheir", "Oasis", "Errahma",
]
PREFIX = {
    "oil_change": "Vidange", "mechanic": "Mécanique", "body_shop": "Tôlerie", "service_station": "Station",
    "heavy_vehicle": "Poids lourds", "motorcycle": "Motos", "dealership": "Auto", "fleet": "Parc",
    "scrapyard": "Casse", "agricultural": "Agri", "car_wash": "Lavage",
}
# commune, lat, lng of the new site and of the inactive site
NEW_SITE = ("Bab Ezzouar", 36.7155, 3.1905)
IDLE_SITE = ("Kouba", 36.7290, 3.0790)
OIL_SITES = 38
WASHES = 4


OSM_FILE = Path(__file__).resolve().parent.parent / "data" / "osm_sites.json"


def sites() -> list[dict]:
    if OSM_FILE.exists():
        return [{k: r[k] for k in ("name", "type", "waste", "capacity", "daily", "commune", "lat", "lng")}
                for r in json.loads(OSM_FILE.read_text(encoding="utf-8"))["sites"]]
    return fictional_sites()


def fictional_sites() -> list[dict]:
    rnd = random.Random(7)
    names, rows = list(COMMUNES), []
    for i in range(OIL_SITES + WASHES):
        kind, capacity, daily = KINDS[i % len(KINDS)] if i < OIL_SITES else ("car_wash", 600, 55)
        commune = names[(i * 3) % len(names)]
        lat, lng = COMMUNES[commune]
        rows.append({
            "name": f"{PREFIX[kind]} {WORDS[(i * 7) % len(WORDS)]}",
            "type": kind,
            "waste": "oily_water" if kind == "car_wash" else "oil",
            "capacity": capacity,
            "daily": daily * rnd.uniform(0.8, 1.2),
            "commune": commune,
            "lat": round(lat + rnd.uniform(-0.011, 0.011), 5),
            "lng": round(lng + rnd.uniform(-0.014, 0.014), 5),
        })
    return rows


def points() -> list[tuple[float, float]]:
    return [DEPOT[1:], DELIVERY[1:], NEW_SITE[1:], IDLE_SITE[1:], *((s["lat"], s["lng"]) for s in sites())]
