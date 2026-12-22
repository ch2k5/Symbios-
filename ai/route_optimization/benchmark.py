"""Our model against collectors who choose on their own. Same region, same days, same limits.

    python -m ai.route_optimization.benchmark [regions per load] [methods to run again, the others are kept]

Three loads, because the gain depends on how busy the collectors are.
"""

import os

os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")  # one thread each: the work is shared between processes

import csv
import json
import statistics as st
import sys
from multiprocessing import Pool
from pathlib import Path

from .agent import trained
from .methods import BASELINES, at_random, our_agent, our_list, our_plan
from .world import FUEL_PER_100KM, World

RESULTS = Path(__file__).parent / "results"
LOADS = {"calm": 250, "busy": 400, "overloaded": 600}  # workshops for two trucks
METHODS = {**BASELINES, "our_list": our_list(), "our_plan": our_plan(), "our_plan_alone": our_plan(team=False),
           **({"our_agent": our_agent(trained())} if trained() else {})}
DAYS, WARM = 24, 6
DIESEL_DA = 31  # DA per litre since 1 January 2026
CO2_PER_LITRE = 2.68  # kg per litre of diesel burned


def one(task):
    load, method, seed = task
    choose = at_random(seed) if method == "random" else METHODS[method]
    r = World(seed, workshops=LOADS[load]).run(choose, DAYS, WARM)
    fuel = r.km * FUEL_PER_100KM / 100
    days = DAYS * 6 / 7
    waits = sorted(r.waits)
    return {
        "load": load, "method": method, "seed": seed,
        "litres_day": r.litres / days, "useful_day": r.useful / days, "clean_day": r.clean / days, "km_day": r.km / days,
        "driving_h_day": r.driving / 60 / days, "stops_day": r.stops / days, "fuel_day": fuel / days,
        "litres_per_km": r.litres / r.km, "litres_per_stop": r.litres / r.stops, "km_per_1000L": 1000 * r.km / r.litres,
        "fuel_per_1000L": 1000 * fuel / r.litres, "no_room_day": r.lost / DAYS, "wait_mean": st.mean(waits),
        "wait_95": waits[int(0.95 * len(waits))], "wait_max": waits[-1], "late_open": r.open_late,
        "late_share": 100 * sum(w > 7 for w in waits) / len(waits),
    }


def main(regions=12, *again):
    tasks = [(l, m, s) for s in range(regions) for l in LOADS for m in again or METHODS]
    with Pool(10) as pool:
        rows = pool.map(one, tasks, chunksize=1)
    RESULTS.mkdir(exist_ok=True)
    if again:
        with open(RESULTS / "runs.csv", newline="") as f:
            rows += [{k: v if k in ("load", "method") else int(v) if k == "seed" else float(v) for k, v in r.items()}
                     for r in csv.DictReader(f) if r["method"] not in again]
        rows.sort(key=lambda r: (r["seed"], list(LOADS).index(r["load"]), list(METHODS).index(r["method"])))
    with open(RESULTS / "runs.csv", "w", newline="") as f:
        out = csv.DictWriter(f, rows[0])
        out.writeheader()
        out.writerows({k: round(v, 3) if isinstance(v, float) else v for k, v in r.items()} for r in rows)
    keys = [k for k in rows[0] if k not in ("load", "method", "seed")]
    got = {(r["load"], r["method"], r["seed"]): r for r in rows}
    summary = {l: {m: {k: round(st.mean(got[l, m, s][k] for s in range(regions)), 2) for k in keys} for m in METHODS} for l in LOADS}
    # Same region with and without us, so the difference is not luck: 95% interval of the paired gain.
    gains = {}
    for l in LOADS:
        for base in BASELINES:
            for k in ("litres_day", "clean_day", "km_day", "km_per_1000L", "no_room_day", "wait_mean"):
                d = [100 * (got[l, "our_plan", s][k] / got[l, base, s][k] - 1) for s in range(regions) if got[l, base, s][k]]
                gains[f"{l}|{base}|{k}"] = [round(st.mean(d), 1), round(1.96 * st.stdev(d) / len(d) ** 0.5, 1)]
    learned = {}  # what the agent adds to the hand-tuned model, region by region
    for l in LOADS if "our_agent" in METHODS else ():
        for k in ("litres_day", "useful_day", "clean_day", "km_day", "no_room_day", "wait_max", "goal"):
            worth = lambda m, s: got[l, m, s][k] if k != "goal" else got[l, m, s]["useful_day"] - got[l, m, s]["no_room_day"] * 7 / 6 - 2 * got[l, m, s]["km_day"]
            d = [100 * (worth("our_agent", s) / worth("our_plan", s) - 1) for s in range(regions) if worth("our_plan", s)]
            learned[f"{l}|{k}"] = [round(st.mean(d), 1), round(1.96 * st.stdev(d) / len(d) ** 0.5, 1)]
    (RESULTS / "summary.json").write_text(json.dumps(
        {"regions": regions, "days": DAYS, "loads": LOADS, "diesel_da": DIESEL_DA, "co2_per_litre": CO2_PER_LITRE,
         "means": summary, "gain_percent_vs": gains, "agent_vs_plan_percent": learned}, indent=1))
    for l in LOADS:
        print(f"\n{l} ({LOADS[l]} workshops)")
        print(f"{'':15}" + "".join(f"{k[:13]:>14}" for k in keys[:4] + ["litres_per_km", "no_room_day", "wait_mean", "wait_max", "late_open"]))
        for m in METHODS:
            print(f"{m:15}" + "".join(f"{summary[l][m][k]:14.1f}" for k in keys[:4] + ["litres_per_km", "no_room_day", "wait_mean", "wait_max", "late_open"]))


if __name__ == "__main__":
    main(*map(int, sys.argv[1:2]), *sys.argv[2:])
