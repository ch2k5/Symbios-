"""Trains the forecasts and compares them with simple methods. From the project folder, about a minute:

    python -m ai.forecasting.train

Time is respected: train on the first months, adjust on the next ones, judge on the last ones.
One workshop in four is never seen in training, to know what happens when a new one registers.
"""

import json
import os
import time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

from .data import DAYS, shops
from .models import FILE, HORIZON, SIMPLE, Forecaster, ask_rows, error_rows
from .series import FACTS, rows, state

OUT = Path(__file__).parent / "results"
SHOPS, NEW, SEED = 960, 200, 23  # another seed than the one used while building the models
TRAIN, ADJUST, JUDGE = (95, 430), (440, 550), (560, DAYS - HORIZON - 1)
STEP = 6


def collect(task):
    """Every sixth day of some workshops: the facts, and what really happened next."""
    first, count = task
    out = []
    for n, s in enumerate(shops(count, SEED, first), first):
        made, best = np.cumsum(s.real), np.cumsum(s.mean)
        for last in range(TRAIN[0] + n % STEP, JUDGE[1], STEP):
            st = state(s.history, last)
            x, usual = rows(st, HORIZON)
            real = made[last + 1: last + 1 + HORIZON] - made[last]
            reading = [r for r in s.history.readings if r[0] <= last][-1]
            true_stock = reading[2] + made[last] - made[reading[0] - 1] if reading[0] else reading[2] + made[last]
            asked = next((d for d in s.asked if d > last), 10**6) - last
            out.append({"shop": n, "last": last, "x": x, "usual": usual, "real": real, "stock": true_stock, "state": st,
                        "waiting": bool(s.waiting[last]), "asked": np.arange(1, HORIZON + 1) >= asked,
                        "simple": {**{k: f(st, HORIZON) for k, f in SIMPLE.items()}, "perfect": best[last + 1: last + 1 + HORIZON] - best[last]}})
    return out


def boosted(loss="squared_error", **more):
    from sklearn.ensemble import HistGradientBoostingRegressor

    return HistGradientBoostingRegressor(loss=loss, max_iter=300, learning_rate=0.04, max_leaf_nodes=16, min_samples_leaf=300,
                                         l2_regularization=5, random_state=0, **more)


def main():
    from sklearn.ensemble import HistGradientBoostingClassifier
    from sklearn.metrics import brier_score_loss, roc_auc_score

    began = time.time()
    size = 40
    with ProcessPoolExecutor(min(8, os.cpu_count() or 1)) as pool:
        points = [p for part in pool.map(collect, [(i, size) for i in range(0, SHOPS, size)]) for p in part]
    old = SHOPS - NEW
    part = lambda span, who: [p for p in points if span[0] <= p["last"] <= span[1] and who(p["shop"])]
    train, adjust = part(TRAIN, lambda n: n < old), part(ADJUST, lambda n: n < old)
    known, new = part(JUDGE, lambda n: n < old), part(JUDGE, lambda n: n >= old)
    print(f"{len(points):,} situations in {time.time() - began:.0f} s", flush=True)

    stack = lambda ps, k: np.concatenate([p[k] for p in ps])
    # 1. Litres. Big workshops weigh more: the error that matters is in litres.
    x, usual, real = np.vstack([p["x"] for p in train]), stack(train, "usual"), stack(train, "real")
    use = usual > 0.5
    litres = boosted(categorical_features=[FACTS.index("kind")]).fit(x[use], np.clip(real[use] / usual[use], 0, 5), sample_weight=usual[use])
    f = Forecaster(litres, None, None, 0, None, None)

    # 2. Range of the stock, learned on later days than the litres
    def gaps(ps):
        made, x = f.made([p["state"] for p in ps])
        unit = np.array([max(1.0, p["state"].rate) for p in ps])[:, None]
        est = np.array([p["state"].stock for p in ps])[:, None] + made
        true = np.array([p["stock"] + p["real"] for p in ps])
        return np.hstack([x, np.vstack([error_rows(p["state"], HORIZON) for p in ps])]), ((true - est) / unit), est, true, made

    half = (ADJUST[0] + ADJUST[1]) / 2
    a, b = [p for p in adjust if p["last"] < half], [p for p in adjust if p["last"] >= half]
    xa, ea, *_ = gaps(a)
    f.low, f.high = (boosted("quantile", quantile=q).fit(xa, ea.ravel()) for q in (0.1, 0.9))
    xb, eb, *_ = gaps(b)
    miss = np.maximum(f.low.predict(xb).reshape(eb.shape) - eb, eb - f.high.predict(xb).reshape(eb.shape))
    f.widen = np.quantile(miss, 0.8, axis=0)  # conformal correction, for each number of days ahead

    # 3. Requests, for workshops that are not already waiting
    def asking(ps):
        ps = [p for p in ps if not p["waiting"]]
        got = f.from_states([p["state"] for p in ps], asks=False)
        z = np.vstack([ask_rows(p["state"], g.level, g.high) for p, g in zip(ps, got)])
        rule = np.concatenate([g.level / p["state"].h.capacity >= (np.mean(p["state"].fills) if p["state"].fills else 0.75) for p, g in zip(ps, got)])
        return z, np.concatenate([p["asked"] for p in ps]), rule.astype(float)

    z, y, _ = asking(b)  # days the range was not learned on
    f.asks = HistGradientBoostingClassifier(max_iter=140, learning_rate=0.05, max_leaf_nodes=12, min_samples_leaf=300, l2_regularization=5,
                                            monotonic_cst=[1, 1, 1, 1, 0, 0, 0, 0, 1, 1], random_state=0).fit(z, y)

    def judge(ps):
        x, _, est, true, made = gaps(ps)
        real = np.array([p["real"] for p in ps])
        tries = {**{k: np.array([p["simple"][k] for p in ps]) for k in [*SIMPLE, "perfect"]}, "model": made}
        got = f.from_states([p["state"] for p in ps], asks=False)
        inside = np.mean([(g.low <= t) & (t <= g.high) for g, t in zip(got, true)], axis=0)
        z, y, rule = asking(ps)
        p, ahead = f.asks.predict_proba(z)[:, 1], z[:, 8]
        base = np.array([y[ahead == h].mean() for h in range(1, HORIZON + 1)])[ahead.astype(int) - 1]
        return {
            "situations": len(ps),
            "error_percent": {k: {h: round(100 * np.abs(v[:, h - 1] - real[:, h - 1]).sum() / real[:, h - 1].sum(), 2) for h in (1, 3, 7, 10)} for k, v in tries.items()},
            "bias_percent": {k: round(100 * (v[:, 6].sum() / real[:, 6].sum() - 1), 1) for k, v in tries.items()},
            "stock_error_percent": {h: round(100 * np.abs(est[:, h - 1] - true[:, h - 1]).sum() / true[:, h - 1].sum(), 1) for h in (1, 3, 7)},
            "inside_range_percent": {h: round(100 * inside[h - 1], 1) for h in (1, 3, 7, 10)},
            "requests": {"auc": round(roc_auc_score(y, p), 3), "brier": round(brier_score_loss(y, p), 4), "brier_rule": round(brier_score_loss(y, rule), 4),
                         "brier_average": round(brier_score_loss(y, base), 4),
                         "right_percent": round(100 * np.mean((p >= 0.5) == y), 1), "rule_right_percent": round(100 * np.mean((rule >= 0.5) == y), 1),
                         "trust": [[round(float(p[m].mean()), 3), round(float(y[m].mean()), 3), int(m.sum())] for m in
                                   [(p >= lo) & (p < lo + 0.1) for lo in np.arange(0, 1, 0.1)] if m.sum() > 50]},
        }

    report = {"known_workshops": judge(known), "new_workshops": judge(new), "trained_on": {"workshops": old, "situations": len(train), "days": DAYS},
              "seconds": round(time.time() - began)}
    f.report = {"error": report["known_workshops"]["error_percent"]["model"], "simple": report["known_workshops"]["error_percent"]["weekday_average"]}
    OUT.mkdir(exist_ok=True)
    (OUT / "summary.json").write_text(json.dumps(report, indent=1), encoding="utf-8")
    import joblib
    import sklearn

    joblib.dump({"sklearn": sklearn.__version__, "facts": FACTS, "parts": vars(f)}, FILE, compress=3)
    print(json.dumps(report, indent=1))


if __name__ == "__main__":
    main()
