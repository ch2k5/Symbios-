"""Operating values from 02, section 5. Proposed defaults, not industry standards (A-07)."""

import math

REQUEST_TARGET_DAYS = 7  # BR-04
URGENT_SHARE = 0.9  # BR-07
READY_SHARE = 0.6
READY_LITRES = 100
SOON_DAYS = 3
CONFIRM_HOURS = 48  # BR-14
DIFFERENCE_SHARE = 0.05  # BR-15
DIFFERENCE_LITRES = 10
UNUSUAL_SHARE = 0.5
MAX_DAYS_AHEAD = 7
INACTIVE_DAYS = 30

DEFAULT_LITRES_PER_SERVICE = 4  # A-13
# SIMULATED typical litres per open day. Real values must come from a pilot (09, section 6).
TYPICAL_LITRES = {
    "oil_change": 26, "mechanic": 10, "service_station": 16, "dealership": 22,
    "heavy_vehicle": 28, "fleet": 18, "motorcycle": 4, "agricultural": 7,
    "scrapyard": 6, "body_shop": 2, "car_wash": 3, "other": 5,
}

# The workshop is not asked for its capacity: one standard container is assumed, more if it holds more.
CONTAINER_LITRES = {"oil": 200, "oily_water": 1000}

DEPARTURE_S = 8 * 3600
DAY_END_S = 17 * 3600
SERVICE_S = 10 * 60
FALLBACK_DETOUR = 1.3
FALLBACK_SPEED_MS = 30 / 3.6
# Balance between litres and distance is open (OQ-08): one litre is worth this detour.
METRES_PER_LITRE = 100
URGENT_FACTOR = 5


def containers(litres: float, waste_type: str) -> float:
    one = CONTAINER_LITRES[waste_type]
    return one * max(1, math.ceil(litres / one))


def tolerance(litres: float) -> float:
    return max(DIFFERENCE_LITRES, litres * DIFFERENCE_SHARE)
