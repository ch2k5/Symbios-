"""Simulated requests that cover every case. Writes data/requests.csv and data/coverage.md.

    python -m ai.route_optimization.cases
"""

import csv
import itertools
import random
from collections import Counter
from datetime import datetime, timedelta
from pathlib import Path

from .model import Job, value
from .world import CENTRES, KINDS, place_near

DATA = Path(__file__).parent / "data"
QUALITIES = ["likely_good", "not_enough", "to_check", "likely_mixed"]
AGES = {"today": (0, 0.4), "1-2 days": (1, 2.9), "3-5 days": (3, 5.9), "6-7 days": (6, 7), "8-14 days": (8, 14), "15-30 days": (15, 30)}
FILLS = {"nearly empty": (10, 45), "half": (80, 120), "nearly full": (160, 190), "full": (200, 200), "several drums": (240, 800)}
OPENINGS = {"open all day": ("08:00", "17:00"), "mornings only": ("08:00", "12:00"), "afternoons only": ("13:00", "17:00"), "closed today": ("", "")}


def build(seed=5, now=datetime(2026, 12, 22, 8, 0)) -> list[dict]:
    rnd, rows = random.Random(seed), []
    for (quality, age, fill), copy in itertools.product(itertools.product(QUALITIES, AGES, FILLS), range(3)):
        area = rnd.choices(list(CENTRES), k=1)[0]
        lat, lng = place_near(rnd, area)
        opening = rnd.choices(list(OPENINGS), weights=[70, 12, 12, 6])[0]
        sent = now - timedelta(days=rnd.uniform(*AGES[age]))
        days = (now - sent).total_seconds() / 86400
        litres = round(rnd.uniform(*FILLS[fill]))
        rows.append({
            "id": f"R{len(rows) + 1:03d}", "liquid": "oil", "workshop": rnd.choice(list(KINDS)), "area": area,
            "lat": round(lat, 5), "lng": round(lng, 5), "litres": litres, "fill": fill, "quality": quality,
            "sent": sent.isoformat(timespec="minutes"), "days_waiting": round(days, 1), "age": age, "opening": opening,
            "opens": OPENINGS[opening][0], "closes": OPENINGS[opening][1],
            "value": round(value(Job(0, 0, 0, litres, quality, days))),
        })
    for age, fill in itertools.product(AGES, FILLS):  # another liquid: never on the same trip, no quality grade
        area = rnd.choice(list(CENTRES))
        lat, lng = place_near(rnd, area)
        sent = now - timedelta(days=rnd.uniform(*AGES[age]))
        rows.append({
            "id": f"R{len(rows) + 1:03d}", "liquid": "oily_water", "workshop": "car_wash", "area": area,
            "lat": round(lat, 5), "lng": round(lng, 5), "litres": round(rnd.uniform(*FILLS[fill])), "fill": fill, "quality": "",
            "sent": sent.isoformat(timespec="minutes"), "days_waiting": round((now - sent).total_seconds() / 86400, 1), "age": age,
            "opening": "open all day", "opens": "08:00", "closes": "17:00", "value": "",
        })
    return rows


def write():
    rows = build()
    DATA.mkdir(exist_ok=True)
    with open(DATA / "requests.csv", "w", newline="", encoding="utf-8") as f:
        out = csv.DictWriter(f, rows[0])
        out.writeheader()
        out.writerows(rows)
    oil = [r for r in rows if r["liquid"] == "oil"]
    count = Counter((r["quality"], r["age"], r["fill"]) for r in oil)
    lines = [f"# Cases covered by the {len(rows)} simulated requests", "",
             f"All of them are invented. {len(oil)} for oil: every quality x every age x every fill level, at least "
             f"{min(count.values())} times each ({len(count)} combinations). {len(rows) - len(oil)} for oily water.", ""]
    for title, key in (("Quality", "quality"), ("Waiting", "age"), ("Fill level", "fill"), ("Opening today", "opening"), ("Area", "area"), ("Workshop", "workshop")):
        lines += [f"| {title} | Oil requests |", "|---|---|", *(f"| {k} | {n} |" for k, n in Counter(r[key] for r in oil).most_common()), ""]
    (DATA / "coverage.md").write_text("\n".join(lines), encoding="utf-8")
    print(len(rows), "requests,", len(count), "combinations")


if __name__ == "__main__":
    write()
