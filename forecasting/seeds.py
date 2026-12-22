"""Robustness check: repeat the backtest on several random cities (seeds) and report mean +/- std."""
import pandas as pd
from simulator import SimConfig
from backtest import run, summarise

frames = []
for seed in [1, 2, 3, 4, 5]:
    out = run(SimConfig(seed=seed), verbose=False, step=2)
    overall = summarise(*out)[0]
    overall["seed"] = seed
    frames.append(overall.reset_index())
    print(f"seed {seed} done")
df = pd.concat(frames)
cols = ["WAPE_pct", "bias_pct", "ready_F1", "coverage_80pct"]
res = df.groupby("model", sort=False)[cols].agg(["mean", "std"]).round(2)
pd.set_option("display.width", 200)
print(res.to_string())
res.to_csv("output/metrics_5_seeds.csv")
