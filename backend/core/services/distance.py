"""Road distances. Stored matrix first; otherwise straight line x 1.3, marked as an estimate."""

import json
import math
import urllib.request
from functools import lru_cache

from django.conf import settings

from . import rules

MATRIX_FILE = settings.BASE_DIR / "data" / "matrix.json"
Point = tuple[float, float]


def key(p: Point) -> str:
    return f"{p[0]:.5f},{p[1]:.5f}"


@lru_cache(maxsize=1)
def _stored() -> dict:
    if not MATRIX_FILE.exists():
        return {"index": {}, "metres": [], "seconds": []}
    data = json.loads(MATRIX_FILE.read_text())
    data["index"] = {k: i for i, k in enumerate(data["points"])}
    return data


def straight(a: Point, b: Point) -> float:
    la1, lo1, la2, lo2 = map(math.radians, (*a, *b))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 6371000 * 2 * math.asin(math.sqrt(h))


def matrix(points: list[Point]) -> tuple[list[list[int]], list[list[int]], str]:
    """Metres, seconds and the source: "road" only if every pair is a stored road distance."""
    data = _stored()
    ids = [data["index"].get(key(p)) for p in points]
    metres, seconds, source = [], [], "road"
    for i, a in enumerate(points):
        row_m, row_s = [], []
        for j, b in enumerate(points):
            m = s = None
            if i == j:
                m = s = 0
            elif ids[i] is not None and ids[j] is not None:
                m, s = data["metres"][ids[i]][ids[j]], data["seconds"][ids[i]][ids[j]]
            if m is None or s is None:
                source = "estimate"
                m = straight(a, b) * rules.FALLBACK_DETOUR
                s = m / rules.FALLBACK_SPEED_MS
            row_m.append(round(m))
            row_s.append(round(s))
        metres.append(row_m)
        seconds.append(row_s)
    return metres, seconds, source


def fetch(path: str, timeout: float = 4) -> dict | None:
    if not settings.OSRM_URL:
        return None
    request = urllib.request.Request(settings.OSRM_URL + path, headers={"User-Agent": "route-demo/1.0"})
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            data = json.load(response)
    except (OSError, ValueError):
        return None
    return data if data.get("code") == "Ok" else None


def geometry(points: list[Point]) -> list[Point]:
    """Line to draw. Follows roads if the routing service answers, otherwise straight lines."""
    path = ";".join(f"{lng:.5f},{lat:.5f}" for lat, lng in points)
    data = fetch(f"/route/v1/driving/{path}?overview=full&geometries=geojson")
    if not data:
        return [list(p) for p in points]
    return [[round(lat, 5), round(lng, 5)] for lng, lat in data["routes"][0]["geometry"]["coordinates"]]
