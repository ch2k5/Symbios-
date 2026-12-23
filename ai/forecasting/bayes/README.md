# Forecasting (synthetic data)

Forecasts how many litres of used oil each site will hold on each of the next 7 days, so the route optimiser can plan pickups.

```
python simulator.py          # one simulated city, quick sanity summary
python backtest.py           # 60 synthetic sites, full-year rolling backtest -> output/
python backtest.py alger     # 260 real Algiers sites from OpenStreetMap -> output_alger/
python seeds.py              # 60-site backtest on 5 random cities, mean +/- std
python osm_sites.py alger    # rebuild data/sites_alger.csv from the raw OSM export
python export_forecast.py alger 2026-11-15   # mock API response for the frontend -> output_alger/forecast_2026-11-15.json
```

Frontend description and data contract: `docs/12_forecasting_technical_description.md`.

| File | Role |
|---|---|
| `simulator.py` | One year (2026) of production, stock and overflow (hidden truth), plus what the platform sees: profiles, requests, collection records with measurement noise. Sites are random or come from a real list. All volumes are assumptions |
| `osm_sites.py` | Turns an OpenStreetMap export into a site list: coordinates, plus a type taken from the OSM tag and from French/Arabic keywords in the name |
| `models.py` | Baselines B1–B5, the Bayesian online models M1–M3, and an oracle reference |
| `backtest.py` | Day-by-day replay with no look-ahead. Metrics: WAPE, bias, readiness F1, 80% interval coverage, cold start, and an "observable" metric that can also be computed on real data |
| `data/` | OSM raw exports (© OpenStreetMap contributors, ODbL) and the derived site lists |

**Interface for route optimisation:** `model.predict(t, H)` returns `mean, q10, q90` arrays of shape `[n_sites, H]`, giving litres at the end of days `t+1 … t+H` if nobody collects. `output_alger/sites.csv` has real coordinates for routing.

Results on synthetic data show that the method works. They say nothing about real-world accuracy. The OSM site list overrepresents dealers and fuel stations and misses most small garages.
