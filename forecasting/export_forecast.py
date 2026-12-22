"""
Export a forecast snapshot as JSON in the format proposed for the frontend
(see docs/12_forecasting_technical_description.md).

Run:  python export_forecast.py [city] [YYYY-MM-DD]
      python export_forecast.py alger 2026-11-15   -> output_alger/forecast_2026-11-15.json
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

from simulator import SimConfig, simulate
from models import Observations, BayesGammaPoisson

H = 7
MODEL_VERSION = "M3-bayes-calendar-fulldrum-0.1"


def readiness_for_day(litres, cap, open_request, request_age_days):
    """Business rule BR-07 (docs/02). Returns (status, reason)."""
    fill = litres / cap
    if fill >= 0.90:
        return "urgent", "storage_90pct"
    if open_request and request_age_days > 7:
        return "urgent", "request_overdue"
    if open_request:
        return "ready", "open_request"
    if fill >= 0.60:
        return "ready", "storage_60pct"
    if litres >= 100:
        return "ready", "at_least_100l"
    return "not_ready", None


def confidence(n_collections, days_since_last):
    """Proposed rule in docs/09 (Forecast > Confidence)."""
    if n_collections >= 6 and days_since_last is not None and days_since_last <= 14:
        return "high", "6_or_more_collections_recent_data"
    if n_collections >= 3:
        return "medium", "3_or_more_collections"
    return "low", "few_collections" if n_collections else "no_collection_yet"


def export(city="alger", date="2026-11-15"):
    cfg = SimConfig(sites_csv=f"data/sites_{city}.csv") if city != "synthetic" else SimConfig()
    sim = simulate(cfg)
    obs = Observations(sim.sites, sim.collections, sim.dates)
    model = BayesGammaPoisson(obs, "type+declared+maps", calendar=True, censored="impute")
    t = int(np.where(sim.dates == pd.Timestamp(date))[0][0])
    mean, lo, hi = model.predict(t, H)
    days = [sim.dates[t + h] for h in range(1, H + 1)]

    coll = sim.collections[(sim.collections.status == "collected") & (sim.collections.date <= sim.dates[t])]
    req = sim.requests[sim.requests.date <= sim.dates[t]]
    iv = obs.intervals_until(t, model.scheme)
    used = iv.groupby("site").size()

    sites_out = []
    for i, s in sim.sites.iterrows():
        cap = float(s.capacity_l)
        c_i = coll[coll.site_id == i]
        last_coll = c_i.date.max() if len(c_i) else None
        r_i = req[req.site_id == i]
        open_req = None
        if len(r_i):
            last_req = r_i.date.max()
            if last_coll is None or last_req > last_coll:
                open_req = last_req
        days_since = (sim.dates[t] - last_coll).days if last_coll is not None else None
        conf, conf_reason = confidence(len(c_i), days_since)

        day_rows = []
        statuses = []
        for h in range(H):
            age = (days[h] - open_req).days if open_req is not None else 0
            st, why = readiness_for_day(mean[i, h], cap, open_req is not None, age)
            statuses.append((st, why))
        for h in range(H):
            st, why = statuses[h]
            # "soon": not ready today but ready/urgent within the next 3 days
            if st == "not_ready" and any(x[0] in ("ready", "urgent") for x in statuses[h + 1:h + 4]):
                st, why = "soon", "ready_within_3_days"
            day_rows.append(dict(
                date=days[h].strftime("%Y-%m-%d"),
                litres=int(round(mean[i, h])),
                litres_low=int(round(lo[i, h])),
                litres_high=int(round(hi[i, h])),
                fill_pct=int(round(100 * mean[i, h] / cap)),
                overflow_risk=bool(hi[i, h] >= cap),
                site_closed=bool(obs.exposure(i, t + h, t + h + 1, model.scheme) == 0),
                readiness=st,
                readiness_reason=why,
            ))

        n_used = int(used.get(i, 0))
        sites_out.append(dict(
            site_id=int(i),
            name=s.get("name", "") or None,
            site_type=s.site_type,
            lat=float(s.lat) if "lat" in s else None,
            lon=float(s.lon) if "lon" in s else None,
            commune=None,
            waste_type="used_oil",
            capacity_l=int(cap),
            confidence=conf,
            confidence_reason=conf_reason,
            last_real_data=dict(date=last_coll.strftime("%Y-%m-%d"), kind="collection") if last_coll is not None else None,
            open_request_date=open_req.strftime("%Y-%m-%d") if open_req is not None else None,
            basis=dict(
                method="history" if n_used else "starting_estimate",
                pickups_used=n_used,
                fill_rate_l_per_working_day=round(float(model.rate(i, t)), 1),
                starting_estimate_from=["site_type", "declared_oil_changes", "maps_listing"],
                calendar_adjusted=True,
            ),
            days=day_rows,
        ))

    totals = [dict(date=days[h].strftime("%Y-%m-%d"),
                   litres=int(round(mean[:, h].sum())),
                   litres_low=int(round(lo[:, h].sum())),
                   litres_high=int(round(hi[:, h].sum())),
                   sites_ready_or_urgent=sum(1 for s in sites_out if s["days"][h]["readiness"] in ("ready", "urgent")))
              for h in range(H)]

    out = dict(
        generated_at=(sim.dates[t] + pd.Timedelta(hours=23, minutes=30)).strftime("%Y-%m-%dT%H:%M:%S+01:00"),
        forecast_date=sim.dates[t].strftime("%Y-%m-%d"),
        horizon_days=H,
        model_version=MODEL_VERSION,
        status="ok",
        units="litres",
        data_origin="simulated",
        totals_by_day=totals,
        sites=sites_out,
    )
    folder = Path(__file__).parent / ("output" if city == "synthetic" else f"output_{city}")
    folder.mkdir(exist_ok=True)
    path = folder / f"forecast_{date}.json"
    path.write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    return path, out


if __name__ == "__main__":
    city = sys.argv[1] if len(sys.argv) > 1 else "alger"
    date = sys.argv[2] if len(sys.argv) > 2 else "2026-11-15"
    path, out = export(city, date)
    sys.stdout.reconfigure(encoding="utf-8")
    print(f"wrote {path} ({path.stat().st_size // 1024} KB, {len(out['sites'])} sites)")
    print(json.dumps(out["totals_by_day"][:2], indent=1))
    print(pd.Series([s["confidence"] for s in out["sites"]]).value_counts().to_dict(),
          pd.Series([s["days"][0]["readiness"] for s in out["sites"]]).value_counts().to_dict())
