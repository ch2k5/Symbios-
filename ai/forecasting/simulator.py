"""
Synthetic used-oil simulator for one Algerian city.

It produces two kinds of data:
  * HIDDEN TRUTH  - what really happens each day at each site (production, stock, overflow).
                    Only used to score the forecasts. In real life nobody sees this.
  * OBSERVATIONS  - what the platform would actually see: site profiles, requests,
                    and collection records written by collectors (with measurement noise).

The forecasting models are only allowed to read OBSERVATIONS.

Every number below is an ASSUMPTION chosen to look plausible. None of it is measured
in Algeria. Change the tables, re-run, and check the conclusions still hold.
"""
from __future__ import annotations

from dataclasses import dataclass
import numpy as np
import pandas as pd

# ---------------------------------------------------------------------------
# Site types (assumptions)
# share, oil changes per open day, litres per change, storage capacity (L),
# probability of opening on Friday, probability of being listed on Google Maps
# ---------------------------------------------------------------------------
SITE_TYPES = {
    #                  share  chg/day  L/chg  cap_L  open_fri  on_maps
    "vidange":         (0.32,  6.0,    4.5,   400,   0.15,     0.60),
    "mecanicien":      (0.24,  2.5,    4.5,   200,   0.10,     0.45),
    "station_service": (0.10,  5.0,    4.5,   600,   0.90,     0.95),
    "concessionnaire": (0.05,  4.0,    5.0,   600,   0.00,     0.95),
    "poids_lourds":    (0.07,  1.2,   25.0,  1000,   0.10,     0.40),
    "parc_roulant":    (0.05,  0.8,   15.0,  1000,   0.00,     0.20),
    "atelier_motos":   (0.07,  3.0,    1.2,   100,   0.10,     0.40),
    "tolier":          (0.10,  0.3,    4.5,   200,   0.05,     0.40),
    # tyre, windscreen, A/C, electrics, brakes...: rarely change oil. Share 0 = only appears in real (OSM) site lists
    "specialiste":     (0.00,  0.2,    4.5,   200,   0.05,     0.50),
}

# Default litres per oil change the APP knows per type (what an owner would be told).
TYPE_DEFAULT_LITRES = {k: v[2] for k, v in SITE_TYPES.items()}


# ---------------------------------------------------------------------------
# Calendar (approximate 2026 dates; check before using in a pitch)
# ---------------------------------------------------------------------------
PUBLIC_HOLIDAYS_2026 = [
    "2026-01-01", "2026-01-12",                      # New Year, Yennayer
    "2026-03-20", "2026-03-21", "2026-03-22",        # Eid al-Fitr (approx.)
    "2026-05-01",
    "2026-05-26", "2026-05-27", "2026-05-28",        # Eid al-Adha (approx.)
    "2026-07-05", "2026-11-01",
]

# (start, end, factor_truth, factor_model). The model's guess is deliberately NOT equal to
# the truth: in real life we would only know the dates, not the exact effect.
SEASONAL_PERIODS_2026 = [
    ("2026-02-18", "2026-03-09", 0.80, 0.85),   # Ramadan, lower activity
    ("2026-03-10", "2026-03-19", 1.20, 1.15),   # last days of Ramadan, pre-Eid rush
    ("2026-05-16", "2026-05-25", 1.10, 1.05),   # before Eid al-Adha
    ("2026-07-01", "2026-08-31", 1.15, 1.10),   # summer travel, servicing before trips
]


def calendar_factor(dates: pd.DatetimeIndex, which: str) -> np.ndarray:
    """Multiplier per day. which = 'truth' | 'model' | 'holidays_only'."""
    f = np.ones(len(dates))
    if which in ("truth", "model"):
        col = 2 if which == "truth" else 3
        for period in SEASONAL_PERIODS_2026:
            mask = (dates >= period[0]) & (dates <= period[1])
            f[mask] = period[col]
    hol = dates.isin(pd.to_datetime(PUBLIC_HOLIDAYS_2026))
    f[hol] = 0.0
    return f


@dataclass
class SimConfig:
    n_sites: int = 60
    start: str = "2026-01-01"
    n_days: int = 365
    seed: int = 7
    # collection process (a crude stand-in for the real route optimiser)
    max_stops_per_day: int = 9
    sweep_every_days: int = 28        # a site not visited for this long gets a routine visit
    request_threshold: float = 0.75   # owners request when the drum is this full ...
    missed_visit_prob: float = 0.05   # closed, owner absent, wrong address
    partial_empty_prob: float = 0.10  # truck nearly full, some oil left behind
    nb_shape: float = 5.0             # day-to-day overdispersion of oil changes
    regime_change_share: float = 0.10 # sites whose activity shifts mid-year
    august_holiday_share: float = 0.08
    sites_csv: str | None = None      # e.g. "data/sites_alger.csv": real locations and types from OSM
    stops_per_site: float = 0.15      # daily collection capacity when using a real site list


@dataclass
class SimResult:
    dates: pd.DatetimeIndex
    sites: pd.DataFrame          # OBSERVABLE profile
    sites_truth: pd.DataFrame    # hidden parameters
    collections: pd.DataFrame    # OBSERVABLE collection records (incl. missed visits)
    requests: pd.DataFrame       # OBSERVABLE requests
    production: np.ndarray       # hidden [site, day] litres produced
    stock_end: np.ndarray        # hidden [site, day] litres in storage at end of day
    overflow: np.ndarray         # hidden [site, day] litres lost because storage was full
    true_rate: np.ndarray        # hidden [site, day] expected litres (mean of the process)


def simulate(cfg: SimConfig = SimConfig()) -> SimResult:
    rng = np.random.default_rng(cfg.seed)
    dates = pd.date_range(cfg.start, periods=cfg.n_days, freq="D")
    real = None
    if cfg.sites_csv:                                   # real locations and types (OSM)
        from pathlib import Path
        real = pd.read_csv(Path(__file__).parent / cfg.sites_csv, encoding="utf-8")
        types = real.site_type.to_numpy()
        n = len(real)
        cfg = SimConfig(**{**cfg.__dict__, "max_stops_per_day": max(1, round(cfg.stops_per_site * n))})
    else:
        n = cfg.n_sites
        names = list(SITE_TYPES)
        shares = np.array([SITE_TYPES[k][0] for k in names])
        types = rng.choice(names, size=n, p=shares / shares.sum())
    D = cfg.n_days

    # ---------------- site profiles ----------------

    rows, truth_rows = [], []
    for i, t in enumerate(types):
        _, chg, lpc, cap, p_fri, p_maps = SITE_TYPES[t]
        site_mult = rng.lognormal(0.0, 0.5)              # sites of the same type differ a lot
        true_chg = chg * site_mult
        true_lpc = lpc * rng.lognormal(0.0, 0.10)
        open_fri = rng.random() < p_fri
        # Owners' declarations: noisy and slightly optimistic (assumption)
        declared_chg = true_chg * rng.lognormal(0.10, 0.35)
        # Google Maps popularity tracks CUSTOMERS (oil changes), not litres, and is noisy
        on_maps = rng.random() < p_maps
        n_reviews = int(np.round(np.exp(1.5 + 0.9 * np.log(true_chg + 0.5) + rng.normal(0, 0.7)))) if on_maps else np.nan
        measure = rng.choice(["graduated_container", "estimate"], p=[0.4, 0.6])
        rows.append(dict(site_id=i, site_type=t, capacity_l=cap, open_friday=open_fri,
                         declared_changes_per_day=round(declared_chg, 1),
                         maps_listed=on_maps, maps_reviews=n_reviews, measure_method=measure))
        truth_rows.append(dict(site_id=i, true_changes_per_day=true_chg, true_litres_per_change=true_lpc,
                               request_propensity=rng.beta(2, 2)))
    sites = pd.DataFrame(rows)
    if real is not None:
        sites.insert(1, "name", real.name.fillna("").values)
        sites.insert(2, "lat", real.lat.values)
        sites.insert(3, "lon", real.lon.values)
        sites.insert(4, "osm_id", real.osm_id.values)
    sites_truth = pd.DataFrame(truth_rows)

    # ---------------- hidden daily expected production ----------------
    wd = dates.weekday.values  # Mon=0 ... Fri=4, Sat=5
    cal = calendar_factor(dates, "truth")
    true_rate = np.zeros((n, D))
    for i in range(n):
        week = np.ones(D)
        week[wd == 5] = 1.10   # Saturday: busy after the weekend
        week[wd == 3] = 0.90   # Thursday: quieter
        week[wd == 4] = 0.60 if sites.open_friday[i] else 0.0
        regime = np.ones(D)
        if rng.random() < cfg.regime_change_share:      # new competitor, new contract, etc.
            day = rng.integers(90, 300)
            regime[day:] = rng.uniform(0.6, 1.5)
        if rng.random() < cfg.august_holiday_share:     # closed two weeks in August
            s = rng.integers(212, 230)
            regime[s:s + 14] = 0.0
        tr = sites_truth.loc[i]
        true_rate[i] = tr.true_changes_per_day * tr.true_litres_per_change * week * cal * regime

    # Realised production: negative-binomial oil changes x litres per change
    production = np.zeros((n, D))
    for i in range(n):
        lpc = sites_truth.true_litres_per_change[i]
        mu_chg = true_rate[i] / lpc
        k = cfg.nb_shape
        p = k / (k + np.maximum(mu_chg, 1e-9))
        changes = np.where(mu_chg > 0, rng.negative_binomial(k, p), 0)
        production[i] = changes * lpc * np.clip(rng.normal(1, 0.08, D), 0.6, 1.4)

    # ---------------- day-by-day stock and collection process ----------------
    cap = sites.capacity_l.values.astype(float)
    stock = rng.uniform(0, 0.5, n) * cap
    stock_end = np.zeros((n, D))
    overflow = np.zeros((n, D))
    last_visit = -rng.integers(0, cfg.sweep_every_days, n)    # stagger routine visits
    pending = {}                                                # site -> (request_day, due_day)
    coll_rows, req_rows = [], []
    noise_sd = np.where(sites.measure_method == "graduated_container", 0.03, 0.15)

    for d in range(D):
        stock += production[:, d]
        over = np.maximum(0, stock - cap)
        overflow[:, d] = over
        stock = np.minimum(stock, cap)

        # owners send requests when the drum is getting full
        for i in range(n):
            if i not in pending and stock[i] >= cfg.request_threshold * cap[i] \
                    and rng.random() < sites_truth.request_propensity[i]:
                due = d + 1 + rng.geometric(0.5) - 1
                pending[i] = (d, due)
                req_rows.append(dict(site_id=i, date=dates[d]))

        # today's visits: due requests first, then routine sweep
        due_req = sorted([i for i, (rd, du) in pending.items() if du <= d], key=lambda i: pending[i][0])
        sweep = [i for i in np.argsort(last_visit) if d - last_visit[i] >= cfg.sweep_every_days and i not in due_req]
        visits = (due_req + list(sweep))[:cfg.max_stops_per_day]
        if wd[d] == 4 or cal[d] == 0:      # collectors do not work on Fridays or public holidays
            visits = []

        for i in visits:
            reason = "request" if i in pending else "routine"
            closed_today = true_rate[i, d] == 0
            if closed_today or rng.random() < cfg.missed_visit_prob:
                coll_rows.append(dict(site_id=i, date=dates[d], reason=reason, status="missed",
                                      collected_l=np.nan, left_l=np.nan, drum_was_full=np.nan))
                if i in pending:
                    pending[i] = (pending[i][0], d + 1)
                continue
            before = stock[i]
            full = before >= 0.97 * cap[i]
            left = 0.0 if rng.random() > cfg.partial_empty_prob else before * rng.uniform(0.2, 0.5)
            collected = before - left
            rec = max(0.0, collected * (1 + rng.normal(0, noise_sd[i])))
            rec_left = max(0.0, left * (1 + rng.normal(0, 0.2))) if left > 0 else 0.0
            coll_rows.append(dict(site_id=i, date=dates[d], reason=reason, status="collected",
                                  collected_l=round(rec, 1), left_l=round(rec_left, 1), drum_was_full=bool(full)))
            stock[i] = left
            last_visit[i] = d
            pending.pop(i, None)

        stock_end[:, d] = stock

    collections = pd.DataFrame(coll_rows)
    requests = pd.DataFrame(req_rows)
    return SimResult(dates, sites, sites_truth, collections, requests,
                     production, stock_end, overflow, true_rate)


if __name__ == "__main__":
    r = simulate()
    ok = r.collections[r.collections.status == "collected"]
    print(r.sites.site_type.value_counts().to_string())
    print(f"\ncollections: {len(ok)}  missed: {(r.collections.status == 'missed').sum()}  requests: {len(r.requests)}")
    print(f"litres produced: {r.production.sum():,.0f}  lost to overflow: {r.overflow.sum():,.0f} "
          f"({100 * r.overflow.sum() / r.production.sum():.1f}%)")
