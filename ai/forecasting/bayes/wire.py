"""The JSON form of the engine's inputs and outputs: the contract between the backend and the AI service.

Both sides import this module, so the format is written once. Plain JSON only: dates as ISO strings, keys as strings
(JSON objects cannot have integer keys; the caller converts them back).
"""

from datetime import date

from .engine import Reading, SiteForecast, SiteInput

VERSION = 1


def site_to_json(s: SiteInput) -> dict:
    return {
        "key": str(s.key), "kind": s.kind, "capacity": s.capacity, "open_days": sorted(s.open_days),
        "declared_per_day": s.declared_per_day, "unit": s.unit,
        "readings": [[r.day.isoformat(), r.before, r.after] for r in s.readings],
    }


def site_from_json(d: dict) -> SiteInput:
    return SiteInput(
        key=d["key"], kind=d["kind"], capacity=float(d["capacity"]), open_days=frozenset(int(x) for x in d["open_days"]),
        declared_per_day=d.get("declared_per_day"), unit=float(d.get("unit", 4.0)),
        readings=[Reading(date.fromisoformat(day), float(before), float(after)) for day, before, after in d["readings"]])


def forecast_to_json(f: SiteForecast) -> dict:
    return {"key": str(f.key), "rate": f.rate, "alpha": f.alpha, "beta": f.beta, "unit": f.unit, "method": f.method,
            "pickups_used": f.pickups_used, "starting_rate": f.starting_rate}


def forecast_from_json(d: dict, key=None) -> SiteForecast:
    return SiteForecast(key=d["key"] if key is None else key, rate=d["rate"], alpha=d["alpha"], beta=d["beta"],
                        unit=d["unit"], method=d["method"], pickups_used=d["pickups_used"], starting_rate=d["starting_rate"])
