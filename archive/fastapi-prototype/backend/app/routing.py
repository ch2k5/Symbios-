"""Driving routes.

Follows the approach the earlier backend took: ask OSRM for a road route, and
fall back to a straight line scaled by a detour factor when it cannot answer —
clearly marked as an estimate, so the app never presents a guess as a road.

The public OSRM demo server is fine for development but forbids production
use; point OSRM_URL at your own instance before deploying, or set it empty to
always use the estimate. Note that the coordinates of a site are sent to
whichever server is configured.
"""

import logging
import math

import httpx

from .config import settings

log = logging.getLogger("qatra.routing")

Point = tuple[float, float]  # (latitude, longitude)

#: Roads are longer than the crow flies. The earlier backend used the same
#: factor, with ~8.3 m/s (30 km/h) for town driving.
DETOUR = 1.3
SPEED_MS = 8.3


def straight_metres(a: Point, b: Point) -> float:
    """Great-circle distance, in metres."""
    lat1, lon1, lat2, lon2 = map(math.radians, (*a, *b))
    h = (
        math.sin((lat2 - lat1) / 2) ** 2
        + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    )
    return 6371000 * 2 * math.asin(math.sqrt(h))


def _estimate(start: Point, end: Point) -> dict:
    metres = straight_metres(start, end) * DETOUR
    return {
        "source": "estimate",
        "distance_m": round(metres),
        "duration_s": round(metres / SPEED_MS),
        "points": [list(start), list(end)],
    }


def route(start: Point, end: Point) -> dict:
    """A line to drive, as `{source, distance_m, duration_s, points}`.

    `points` is [[lat, lng], …]; `source` is "road" or "estimate". Never
    raises: a missing route must not stop a collector from setting off.
    """
    base = settings.osrm_url.rstrip("/") if settings.osrm_url else ""
    if not base:
        return _estimate(start, end)

    path = (
        f"/route/v1/driving/"
        f"{start[1]:.5f},{start[0]:.5f};{end[1]:.5f},{end[0]:.5f}"
    )
    try:
        with httpx.Client(timeout=6) as client:
            response = client.get(
                base + path,
                params={"overview": "full", "geometries": "geojson"},
                headers={"user-agent": "qatra/0.1 (collection routing)"},
            )
            response.raise_for_status()
            data = response.json()
    except Exception:  # noqa: BLE001 - fall back rather than fail the screen
        log.warning("routing service did not answer; using an estimate")
        return _estimate(start, end)

    if data.get("code") != "Ok" or not data.get("routes"):
        return _estimate(start, end)

    leg = data["routes"][0]
    return {
        "source": "road",
        "distance_m": round(leg.get("distance", 0)),
        "duration_s": round(leg.get("duration", 0)),
        # OSRM gives GeoJSON, which is [longitude, latitude].
        "points": [
            [round(lat, 5), round(lng, 5)]
            for lng, lat in leg["geometry"]["coordinates"]
        ],
    }
