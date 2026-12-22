"""
Rolling backtest: replay the year day by day. On each day t every model sees only the
observations up to t, forecasts days t+1..t+7, and is scored against the hidden truth.

Run:  python backtest.py            (writes CSV and PNG files to ./output)
"""
from __future__ import annotations

import time
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

from simulator import SimConfig, simulate
from models import (Observations, DeclaredOnly, LastRate, MovingAverage, ExpSmoothing, PooledRegression,
                    BayesGammaPoisson, Oracle)

H = 7
WARMUP = 30
OUT = Path(__file__).parent / "output"
READY = 0.70          # "ready" = drum at least 70% full


def build_models(obs, sim):
    return [
        DeclaredOnly(obs),
        LastRate(obs),
        MovingAverage(obs, k=3),
        ExpSmoothing(obs, a=0.3),
        PooledRegression(obs, "type+declared+maps"),
        BayesGammaPoisson(obs, "type", name="M1 Bayes, prior: type only"),
        BayesGammaPoisson(obs, "type+maps", name="M1 Bayes, prior: type+maps (no declaration)"),
        BayesGammaPoisson(obs, "type+declared", name="M1 Bayes, prior: type+declared"),
        BayesGammaPoisson(obs, "type+declared+maps", name="M1 Bayes, prior: type+declared+maps"),
        BayesGammaPoisson(obs, "type+declared+maps", calendar=True, name="M2 Bayes +maps +calendar"),
        BayesGammaPoisson(obs, "type+declared+maps", calendar=True, censored="impute",
                          name="M3 Bayes +calendar +full-drum fix"),
        Oracle(obs, sim.true_rate),
    ]


def truth_targets(sim):
    """target[i, t, h-1] = litres at site i at the end of day t+h if nobody collects after t."""
    n, D = sim.production.shape
    tgt = np.full((n, D, H), np.nan)
    cap = sim.sites.capacity_l.values[:, None]
    for h in range(1, H + 1):
        acc = np.zeros((n, D))
        for k in range(1, h + 1):
            acc[:, :D - k] += sim.production[:, k:]
        val = np.minimum(cap, sim.stock_end + acc)
        val[:, D - h:] = np.nan
        tgt[:, :, h - 1] = val
    return tgt


def run(cfg=SimConfig(), verbose=True, step=1):
    t0 = time.time()
    sim = simulate(cfg)
    obs = Observations(sim.sites, sim.collections, sim.dates)
    models = build_models(obs, sim)
    n, D = obs.n, obs.D
    days = list(range(WARMUP, D - 1, step))
    P = {m.name: (np.full((n, D, H), np.nan), np.full((n, D, H), np.nan), np.full((n, D, H), np.nan)) for m in models}
    for t in days:
        for m in models:
            mean, lo, hi = m.predict(t, H)
            P[m.name][0][:, t], P[m.name][1][:, t], P[m.name][2][:, t] = mean, lo, hi
    if verbose:
        print(f"simulated + backtested {len(days)} days x {len(models)} models in {time.time() - t0:.0f}s")
    return sim, obs, models, P, truth_targets(sim), days


def summarise(sim, obs, models, P, tgt, days):
    OUT.mkdir(exist_ok=True)
    cap = obs.cap[:, None, None]
    sl = np.s_[:, days, :]
    rows = []
    for m in models:
        mean, lo, hi = P[m.name]
        y, f = tgt[sl], mean[sl]
        ok = ~np.isnan(y)
        err = f[ok] - y[ok]
        yt = (tgt[sl] >= READY * cap)[ok]
        yp = (mean[sl] >= READY * cap)[ok]
        tp, fp, fn = (yt & yp).sum(), (~yt & yp).sum(), (yt & ~yp).sum()
        row = dict(model=m.name,
                   MAE_litres=np.abs(err).mean(),
                   WAPE_pct=100 * np.abs(err).sum() / y[ok].sum(),
                   bias_pct=100 * err.sum() / y[ok].sum(),
                   ready_precision=tp / max(tp + fp, 1),
                   ready_recall=tp / max(tp + fn, 1))
        row["ready_F1"] = 2 * row["ready_precision"] * row["ready_recall"] / max(row["ready_precision"] + row["ready_recall"], 1e-9)
        if m.gives_interval:
            inside = (y[ok] >= lo[sl][ok] - 1e-6) & (y[ok] <= hi[sl][ok] + 1e-6)
            row["coverage_80pct"] = 100 * inside.mean()
        rows.append(row)
    overall = pd.DataFrame(rows).set_index("model")

    # WAPE per horizon
    hz = {}
    for m in models:
        mean = P[m.name][0]
        hz[m.name] = [100 * np.nansum(np.abs(mean[:, days, h] - tgt[:, days, h])) / np.nansum(tgt[:, days, h]) for h in range(H)]
    horizon = pd.DataFrame(hz, index=[f"h={h + 1}" for h in range(H)]).T

    # Cold start: error as a function of how many usable pickups the site had at forecast time
    iv = obs.intervals[~obs.intervals.censored]
    n_seen = np.zeros((obs.n, obs.D))
    for r in iv.itertuples():
        n_seen[r.site, r.end:] += 1
    buckets = [(0, 0, "0"), (1, 1, "1"), (2, 2, "2"), (3, 4, "3-4"), (5, 999, "5+")]
    cs = {}
    h3 = 2
    for m in models:
        mean = P[m.name][0]
        vals = []
        for lo_b, hi_b, _ in buckets:
            mask = (n_seen[:, days] >= lo_b) & (n_seen[:, days] <= hi_b) & ~np.isnan(tgt[:, days, h3])
            e, y = np.abs(mean[:, days, h3] - tgt[:, days, h3])[mask], tgt[:, days, h3][mask]
            vals.append(100 * e.sum() / y.sum() if y.sum() > 0 else np.nan)
        cs[m.name] = vals
    cold = pd.DataFrame(cs, index=[f"{b[2]} pickups seen" for b in buckets]).T
    counts = [int(((n_seen[:, days] >= b[0]) & (n_seen[:, days] <= b[1])).sum()) for b in buckets]

    # Observable metric (what you can compute in real life): forecast made the day before a full
    # pickup vs litres the collector recorded.
    c = sim.collections
    c = c[(c.status == "collected") & (c.left_l == 0) & (c.drum_was_full == False)].copy()
    c["day"] = c.date.map({d: k for k, d in enumerate(sim.dates)})
    c = c[c.day - 1 >= WARMUP]
    obs_rows = {}
    for m in models:
        f = P[m.name][0][c.site_id.values, c.day.values - 1, 0]
        e = f - c.collected_l.values
        obs_rows[m.name] = dict(MAE_vs_recorded=np.abs(e).mean(), WAPE_vs_recorded_pct=100 * np.abs(e).sum() / c.collected_l.sum())
    observable = pd.DataFrame(obs_rows).T

    overall.round(3).to_csv(OUT / "metrics_overall.csv")
    horizon.round(2).to_csv(OUT / "metrics_by_horizon.csv")
    cold.round(2).to_csv(OUT / "metrics_cold_start.csv")
    observable.round(2).to_csv(OUT / "metrics_observable.csv")
    sim.sites.to_csv(OUT / "sites.csv", index=False)
    sim.collections.to_csv(OUT / "collections.csv", index=False)
    sim.requests.to_csv(OUT / "requests.csv", index=False)
    return overall, horizon, cold, counts, observable


def plots(sim, obs, models, P, tgt, days):
    OUT.mkdir(exist_ok=True)
    main = "M3 Bayes +calendar +full-drum fix"
    dates = sim.dates

    # 1. learning curve: weekly WAPE at h=3
    fig, ax = plt.subplots(figsize=(11, 5))
    weeks = pd.Series(days).groupby(np.array(days) // 7)
    for m in models:
        mean = P[m.name][0]
        w = [100 * np.nansum(np.abs(mean[:, g.values, 2] - tgt[:, g.values, 2])) / np.nansum(tgt[:, g.values, 2]) for _, g in weeks]
        ax.plot([dates[g.values[0]] for _, g in weeks], w, label=m.name,
                lw=2.5 if m.name == main else 1.2, ls="--" if m.name.startswith("REF") else "-")
    ax.set_ylabel("Weekly WAPE % (3 days ahead)"); ax.set_title("Forecast error week by week (lower is better)")
    ax.axvspan(pd.Timestamp("2026-02-18"), pd.Timestamp("2026-03-19"), color="grey", alpha=0.12, label="Ramadan")
    ax.legend(fontsize=7, ncol=2); fig.tight_layout(); fig.savefig(OUT / "learning_curve.png", dpi=130); plt.close(fig)

    # 2. example sites: truth vs forecast with 80% band (3 days ahead)
    picks = [int(np.argmax(sim.true_rate.sum(1))), int(np.argsort(sim.true_rate.sum(1))[len(obs.cap) // 2]),
             int(sim.sites.index[sim.sites.site_type == "tolier"][0]) if (sim.sites.site_type == "tolier").any() else 0]
    fig, axes = plt.subplots(len(picks), 1, figsize=(11, 3.2 * len(picks)), sharex=True)
    mean, lo, hi = P[main]
    for ax, i in zip(axes, picks):
        tt = np.array(days)
        tx = dates[np.minimum(tt + 3, len(dates) - 1)]
        ax.plot(tx, tgt[i, tt, 2], color="black", lw=1.2, label="true stock (if not collected)")
        ax.plot(tx, mean[i, tt, 2], color="tab:blue", lw=1.5, label="forecast made 3 days earlier")
        ax.fill_between(tx, lo[i, tt, 2], hi[i, tt, 2], color="tab:blue", alpha=0.2, label="80% range")
        ax.axhline(obs.cap[i], color="red", ls=":", lw=1, label="storage capacity")
        ev = obs.events.get(i)
        if ev is not None:
            ax.scatter(dates[ev[:, 0].astype(int)], np.zeros(len(ev)), marker="^", color="green", s=25, label="pickup")
        ax.set_title(f"site {i} - {sim.sites.site_type[i]}", fontsize=9); ax.set_ylabel("litres")
    axes[0].legend(fontsize=7, ncol=3); fig.tight_layout(); fig.savefig(OUT / "example_sites.png", dpi=130); plt.close(fig)


def bar_cold_start(cold, counts):
    fig, ax = plt.subplots(figsize=(10, 5))
    keep = [m for m in cold.index if not m.startswith("REF")]
    x = np.arange(cold.shape[1]); w = 0.8 / len(keep)
    for k, m in enumerate(keep):
        ax.bar(x + k * w, cold.loc[m].values, w, label=m)
    ax.set_xticks(x + 0.4 - w / 2); ax.set_xticklabels([f"{c}\n(n={n})" for c, n in zip(cold.columns, counts)], fontsize=8)
    ax.set_ylabel("WAPE % (3 days ahead)"); ax.set_title("Cold start: error vs. number of pickups already seen at the site")
    ax.legend(fontsize=7); fig.tight_layout(); fig.savefig(OUT / "cold_start.png", dpi=130); plt.close(fig)


if __name__ == "__main__":
    pd.set_option("display.width", 200); pd.set_option("display.max_columns", 20)
    import sys
    city = sys.argv[1] if len(sys.argv) > 1 else None
    cfg = SimConfig(sites_csv=f"data/sites_{city}.csv") if city else SimConfig()
    if city:
        OUT = OUT.parent / f"output_{city}"
        globals()["OUT"] = OUT
    sim, obs, models, P, tgt, days = run(cfg)
    overall, horizon, cold, counts, observable = summarise(sim, obs, models, P, tgt, days)
    plots(sim, obs, models, P, tgt, days)
    bar_cold_start(cold, counts)
    print("\n=== Overall (all horizons 1-7 days) ===\n", overall.round(2).to_string())
    print("\n=== WAPE % by horizon ===\n", horizon.round(1).to_string())
    print("\n=== Cold start: WAPE % at 3 days ahead, by pickups already seen ===\n", cold.round(1).to_string())
    print("   site-days per bucket:", counts)
    print("\n=== Observable metric: forecast the day before a full pickup vs recorded litres ===\n", observable.round(1).to_string())
