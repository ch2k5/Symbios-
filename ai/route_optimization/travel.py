"""Road distance and time between two points, when no map service is asked.

Fitted on 2,062 real road trips in eastern Algiers (backend/data/matrix.json, from OSRM):
short trips turn more and go slower than long ones. Traffic is not included.
"""

import numpy as np

# straight distance in km: (road km / straight km, km/h)
FIT = [(3, 1.83, 32.0), (6, 1.52, 40.0), (9, 1.47, 44.6), (12, 1.38, 47.4), (float("inf"), 1.30, 52.1)]


class Roads:
    """travel(points) -> (minutes, km). Every new place is measured once against all the others."""

    def __init__(self, places=()):
        self.index, self.places = {}, np.zeros((0, 2))
        self.minutes = self.km = np.zeros((0, 0))
        self.add(places)

    def add(self, places):
        new = [p for p in dict.fromkeys(places) if p not in self.index]
        if not new:
            return
        self.index.update({p: len(self.index) + n for n, p in enumerate(new)})
        self.places = np.vstack([self.places, new])
        la, lo = np.radians(self.places[:, 0]), np.radians(self.places[:, 1])
        h = np.sin((la[:, None] - la) / 2) ** 2 + np.cos(la[:, None]) * np.cos(la) * np.sin((lo[:, None] - lo) / 2) ** 2
        s = 6371 * 2 * np.arcsin(np.sqrt(h))
        kind = np.searchsorted([f[0] for f in FIT[:-1]], s, side="right")
        detour, speed = (np.array([f[k] for f in FIT])[kind] for k in (1, 2))
        self.km = np.where(s < 0.01, 0, s * detour)
        self.minutes = self.km / speed * 60

    def __call__(self, points):
        self.add(points)
        at = np.ix_(*[[self.index[p] for p in points]] * 2)
        return self.minutes[at].tolist(), self.km[at].tolist()

    def pair(self, a, b):
        self.add((a, b))
        i, j = self.index[a], self.index[b]
        return float(self.minutes[i, j]), float(self.km[i, j])
