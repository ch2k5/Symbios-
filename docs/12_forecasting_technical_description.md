# 12 — Forecasting: Technical Description for the Frontend

**Document status:** Working draft, prototype in `ai/forecasting/bayes/`

> **Update (integrated):** the model now runs inside the backend. Engine: `ai/forecasting/bayes/engine.py` (`predict()` is the service entry point). Backend adapter: `backend/core/services/bayes.py`. The API (`/api/gov/forecast`, `/api/gov/sites/<id>`) now returns, per workshop, `low`, `high` (80 % range), `overflow_risk`, `basis {from, pickups_used, rate}`, `confidence` (high/medium/low) and `method` (`bayes` | `boosting` | `average` | `declared`); and for the whole area `range_days [{day, low, high, sites_with_range}]` and `model.error_bayes`. Demo workshops are real OpenStreetMap places (`backend/data/osm_sites.json`, built by `ai/forecasting/bayes/export_backend_sites.py`).

**Audience:** Frontend developers (web dashboard and mobile app)
**Related:** [02 — F-08 Oil forecast, BR-05 to BR-07](02_product_requirements.md) · [07 — screens G-02, G-07, G-09, W-03, W-04, W-07, W-08, W-12, W-18](07_screen_inventory.md) · [09 — Forecast](09_data_and_system_specification.md)

---

## 0. Summary

- The forecast answers one question per site and per day: **"How many litres will be waiting here at the end of that day if nobody collects?"**
- It covers the **next 7 days** and is recalculated **every night** and **after every collection**.
- For each site and day the backend sends:
  - **litres** (best estimate), plus **litres_low and litres_high** (an 80% range)
  - **fill %**
  - **readiness**: `not_ready` | `soon` | `ready` | `urgent`, with a reason
  - **site_closed** (Fridays, holidays)
  - **overflow_risk**
- Per site, it also sends a **confidence level** (`low` | `medium` | `high`) and a **basis**: what the estimate is built on, for "why" text.
- **The frontend never calculates forecasts or readiness.** It only displays what the backend sends.
- **A real sample file exists now:** `ai/forecasting/bayes/output_alger/forecast_2026-11-15.json` has 260 real Algiers locations (from OpenStreetMap) with simulated volumes. Use it to build screens before the API exists.

---

## 1. What the forecast is

| Term | Meaning |
|---|---|
| **Stock** | Litres of used oil in a site's storage (drums or tank) |
| **Forecast for day D** | Expected stock at the **end** of day D, assuming no collection between now and D |
| **Horizon** | 1 to 7 days after the forecast date. Today is never forecast: today's stock comes from the latest real data |
| **Capacity** | Litres the site can store. Stock can never exceed it. Extra oil overflows, which is what we want to prevent |
| **Working day** | A day the site is open. Closed days add 0 litres |
| **Range (litres_low – litres_high)** | The real value should fall inside this range 8 times out of 10 |

Why it exists: the route planner (W-08) uses it to choose which sites to visit and when, **before** owners send requests. Supervisors use it to see what is coming (W-07). Owners use it to see their estimated level (G-02).

---

## 2. How it works (enough to write UI text)

### 2.1 Inputs

| Input | From | Used for |
|---|---|---|
| Site type, capacity, opening days | Site profile (G-01 / W-11) | Starting estimate, closed days |
| Declared oil changes per day | Site profile (owner) | Starting estimate. **The most valuable field for new sites** |
| Listed on a map service, review count | Optional | Small help for the starting estimate |
| Collections: litres taken, litres left, "drum was full" | Collector app (C-03) | **Learning.** Each collection shows how much the site really produced since the last one |
| Requests | Owner app (G-03) | Readiness (an open request makes a site Ready) |
| Calendar: Fridays, public holidays, Ramadan, pre-Eid, summer | Built in | Adjusts expected activity |

### 2.2 Steps

```
Site profile ──► Starting estimate (litres per working day)
                         │
Every collection ──► Update: "this site really produced X litres in Y working days"
                         │        (older collections slowly count less)
                         ▼
               Fill rate per site + how sure we are
                         │
Last known level ──► Stock on each of the next 7 days = last level + rate × working days
                         │        (capped at capacity)
                         ▼
          litres, litres_low, litres_high, fill %, readiness, confidence
```

1. **Starting estimate.** A new site has no history, so the model uses its type and the owner's declared oil changes per day, combined with what the system has learned from similar sites.
2. **Learning.** After each collection, the site's fill rate is updated. After 3–4 collections, the site's own history dominates. Older data counts less, so if a site gets busier or quieter, the forecast follows.
3. **Full drums.** If the drum was already full at pickup, the site produced *at least* that much (the rest overflowed). The model treats this as a minimum, so it doesn't underestimate busy sites.
4. **Calendar.** Closed days add nothing. Ramadan lowers activity, the days before Eid raise it, and summer raises it.
5. **Range.** The model knows how sure it is. Few collections give a wide range; many give a narrow one.

Method name for curious readers: empirical-Bayes Gamma-Poisson updating, with forgetting and a calendar. It is a classic, explainable statistical method, not a black box.

### 2.3 What it does not do
- It does not measure anything. It estimates. Always label it as an estimate.
- It does not know about events nobody records, such as an owner selling oil to someone else.
- Accuracy in the demo comes from **simulated data**. It shows the method works, not how accurate it will be in real life (see section 9).

---

## 3. Where the forecast appears (screen map)

| Screen | What to show | Fields |
|---|---|---|
| **G-02 Home (owner)** | "About 280 L (71%)" + last update date. Optional: "Likely full by Thursday" | `days[0].litres`, `fill_pct`, `last_real_data`, first day with `fill_pct ≥ 90` |
| **G-07 Activity and level (owner)** | After the owner adds activity or corrects the level: the new estimate | Recalculated site forecast |
| **G-09 Suggested pickup (owner)** | Proposed day, estimated litres, why | Day chosen by the planner + `days[d].litres` + `readiness_reason` |
| **W-03 Overview** | 7-day total, number of urgent sites | `totals_by_day`, count of `readiness = urgent` |
| **W-04 Map** | Sites coloured by readiness **for a selected day** (with an icon or label too, never colour alone) | `days[d].readiness`, `lat`, `lon` |
| **W-07 Forecast** | Totals by day (and by commune later), then a site table: litres, range, readiness, confidence, last real data. Plus forecast vs actual | All fields |
| **W-08 / W-09 Route planning** | Planned litres per stop, the reason a stop was chosen | Forecast is an **input** to the planner. Show the planner's numbers, which come from these fields |
| **W-12 Site details** | Chart: forecast with range band, capacity line, past collections. Plus confidence and basis text | Full site object + collection history |
| **W-18 Reports** | Forecast accuracy over time | Accuracy endpoint (section 5.3) |

---

## 4. Data contract (proposed API)

The API doesn't exist yet. These shapes match the sample file, so the frontend can start now. Field names are a proposal; agree on any change with the backend first.

### 4.1 Endpoints

| Method | Path | Returns |
|---|---|---|
| GET | `/api/forecast?date=YYYY-MM-DD&waste_type=used_oil&commune=…` | Full snapshot (structure below). `date` = forecast date, default the latest |
| GET | `/api/sites/{site_id}/forecast` | One site object (same structure as `sites[]` items) |
| GET | `/api/forecast/accuracy?from=…&to=…` | Forecast vs collected (section 5.3) |

### 4.2 Snapshot structure

```json
{
  "generated_at": "2026-11-15T23:30:00+01:00",
  "forecast_date": "2026-11-15",
  "horizon_days": 7,
  "model_version": "M3-bayes-calendar-fulldrum-0.1",
  "status": "ok",
  "units": "litres",
  "data_origin": "simulated",
  "totals_by_day": [
    { "date": "2026-11-16", "litres": 55124, "litres_low": 39809, "litres_high": 69730, "sites_ready_or_urgent": 180 }
  ],
  "sites": [
    {
      "site_id": 42,
      "name": null,
      "site_type": "vidange",
      "lat": 36.7603168,
      "lon": 2.9911038,
      "commune": null,
      "waste_type": "used_oil",
      "capacity_l": 400,
      "confidence": "medium",
      "confidence_reason": "3_or_more_collections",
      "last_real_data": { "date": "2026-10-25", "kind": "collection" },
      "open_request_date": null,
      "basis": {
        "method": "history",
        "pickups_used": 11,
        "fill_rate_l_per_working_day": 13.5,
        "starting_estimate_from": ["site_type", "declared_oil_changes", "maps_listing"],
        "calendar_adjusted": true
      },
      "days": [
        {
          "date": "2026-11-16",
          "litres": 284,
          "litres_low": 204,
          "litres_high": 367,
          "fill_pct": 71,
          "overflow_risk": false,
          "site_closed": false,
          "readiness": "ready",
          "readiness_reason": "storage_60pct"
        }
      ]
    }
  ]
}
```

### 4.3 Field reference

**Snapshot level**

| Field | Type | Notes |
|---|---|---|
| `generated_at` | ISO datetime, Algiers time | When it was calculated. **Older than 24 h means show "out of date"** |
| `forecast_date` | date | Last day of known data. `days[0]` is the day after |
| `horizon_days` | int | 7 |
| `model_version` | string | Show in a small footer or tooltip on W-07 and W-18 |
| `status` | `ok` \| `stale` \| `failed` | See section 6 |
| `data_origin` | `simulated` \| `real` | **Demo: show a visible "Simulated data" badge while this is `simulated`** |
| `totals_by_day[]` | array of 7 | Sums over the sites in the response, after filters |

**Site level**

| Field | Type | Notes |
|---|---|---|
| `site_id` | int | |
| `name` | string \| null | OSM name. Can be null, so fall back to type + id |
| `site_type` | enum | `vidange`, `mecanicien`, `station_service`, `concessionnaire`, `poids_lourds`, `parc_roulant`, `atelier_motos`, `tolier`, `specialiste` |
| `lat`, `lon` | float | WGS84 |
| `commune` | string \| null | **Null in the sample** (not derived yet) |
| `waste_type` | `used_oil` \| `oily_water` | Only `used_oil` in the prototype. Oily water will be a separate forecast; never add the two together |
| `capacity_l` | int | |
| `confidence` | `low` \| `medium` \| `high` | Rule in section 4.4 |
| `confidence_reason` | enum string | `6_or_more_collections_recent_data`, `3_or_more_collections`, `few_collections`, `no_collection_yet` |
| `last_real_data` | object \| null | `{date, kind}`, kind ∈ `collection`, `level_update` (later), `activity` (later). Null means never measured |
| `open_request_date` | date \| null | |
| `basis.method` | `starting_estimate` \| `history` | `starting_estimate` = no usable collection yet |
| `basis.pickups_used` | int | Collections the model learned from |
| `basis.fill_rate_l_per_working_day` | float | For "why" text |
| `basis.starting_estimate_from` | string[] | What the starting estimate used |
| `basis.calendar_adjusted` | bool | |

**Day level** (`days[]`, always 7 items, in date order)

| Field | Type | Notes |
|---|---|---|
| `date` | date | |
| `litres` | int | Best estimate, end of day, ≤ capacity |
| `litres_low`, `litres_high` | int | 80% range. `low ≤ litres ≤ high ≤ capacity` |
| `fill_pct` | int 0–100 | `litres / capacity` |
| `overflow_risk` | bool | `litres_high ≥ capacity`: the drum could be full that day |
| `site_closed` | bool | Litres don't change that day. Show greyed out; no pickup possible |
| `readiness` | enum | `not_ready`, `soon`, `ready`, `urgent` |
| `readiness_reason` | enum \| null | Section 4.4 |

### 4.4 Rules the backend applies (for tooltips and help text)

**Readiness (BR-07)**, highest status wins:

| Status | Condition | `readiness_reason` |
|---|---|---|
| `urgent` | Stock ≥ 90% of capacity | `storage_90pct` |
| `urgent` | Request open for more than 7 days | `request_overdue` |
| `ready` | Open request | `open_request` |
| `ready` | Stock ≥ 60% of capacity | `storage_60pct` |
| `ready` | Stock ≥ 100 L | `at_least_100l` |
| `soon` | Will be ready or urgent within 3 days | `ready_within_3_days` |
| `not_ready` | Otherwise | `null` |

**Confidence** (proposed rule in doc 09):

| Level | Condition |
|---|---|
| `high` | At least 6 collections **and** real data in the last 14 days |
| `medium` | At least 3 collections (or, later, a level update in the last 7 days) |
| `low` | Anything else |

These thresholds are settings and may change. Don't hard-code them in text; use the reason codes.

---

## 5. Display guidance

### 5.1 General
- **Estimated values must look different from measured ones** (requirement for persona P-5). Suggestion: estimates in a lighter weight or italic with "≈", measured values solid. Example: "≈ 280 L (estimated)" vs "240 L collected".
- **Rounding:** show litres to the nearest 10 for estimates ("≈ 280 L"), exact for measured values. Ranges: "200 – 370 L".
- **Never rely on colour alone** for readiness. Use an icon + label + colour. Proposed: Urgent = red + "!", Ready = green + check, Soon = amber + clock, Not ready = grey.
- **Arabic and French:** right-to-left layout for Arabic. Keep numbers and units in Western digits unless the design team decides otherwise. Translate reason codes; never show raw codes.
- **Low confidence:** show a visible "Low confidence" chip and a wider-looking range. Don't hide the forecast.

### 5.2 Suggested text ("why" lines)

| Situation | French | English (reference) |
|---|---|---|
| `basis.method = history` | « Basé sur 11 collectes. Remplissage ≈ 13 L par jour ouvré. » | Based on 11 collections. Fills ≈ 13 L per working day. |
| `basis.method = starting_estimate` | « Nouveau site : estimation à partir du type et des vidanges déclarées. » | New site: estimate from site type and declared oil changes. |
| `overflow_risk` on day D | « Risque de débordement à partir du jeudi. » | Could overflow from Thursday. |
| `site_closed` | « Fermé » | Closed |
| `readiness_reason = storage_60pct` | « Plus de 60 % plein » | Over 60% full |
| `readiness_reason = request_overdue` | « Demande en attente depuis plus de 7 jours » | Request waiting more than 7 days |

Arabic strings to be written by the team.

### 5.3 Charts

**W-12 Site details: forecast chart** (reference image: `ai/forecasting/bayes/output/example_sites.png`)
- X axis: the past 30 days plus the next 7 days.
- Past: measured points at each collection (litres collected), with a vertical marker for each pickup.
- Future: a line for `litres`, a shaded band for `litres_low`–`litres_high`, and a dashed horizontal line at `capacity_l`.
- Closed days greyed in the background.
- Low confidence: lighter band fill plus the chip.

**W-07 Forecast**
- Top: 7 bars for `totals_by_day[].litres`, each with a thin range marker, and a count of ready or urgent sites.
- Below: a sortable site table with name, type, litres for the selected day, range, fill %, readiness, confidence, last real data. Default sort: readiness (urgent first), then fill % descending.
- Day selector shared with W-04 Map.
- **Forecast vs actual:** a scatter or bar chart of the litres forecast the day before each collection vs litres collected (data from the accuracy endpoint).

**W-18 Reports: accuracy**
- Weekly line of forecast error (%), lower is better. Reference image: `ai/forecasting/bayes/output/learning_curve.png`.
- Accuracy endpoint response (proposal):
```json
{ "period": {"from": "2026-10-01", "to": "2026-10-31"},
  "collections_compared": 812,
  "mean_abs_error_l": 54.8,
  "error_pct": 15.7,
  "weekly": [ {"week_start": "2026-10-05", "error_pct": 16.2, "collections": 190} ] }
```

### 5.4 Mobile owner app (G-02)
- Keep it simple: a gauge or bar with "≈ 280 L / 400 L" and "Updated 25 Oct". **Don't show the range to owners** by default (it confuses more than it helps). Show "estimate" clearly.
- If `basis.method = starting_estimate`, add a prompt: "Help us estimate better: how many oil changes do you do per day?" This links to G-07. Better declarations are the biggest accuracy gain for new sites.

---

## 6. States and edge cases

| Case | How to detect | What to show |
|---|---|---|
| Normal | `status = ok` | Forecast |
| Out of date | `generated_at` more than 24 h old, or `status = stale` | Forecast + warning "Forecast from 15 Nov" |
| Calculation failed | `status = failed` | Last valid forecast with its date + warning. Route planning stays possible (manual) |
| New site, no data | `basis.method = starting_estimate`, `last_real_data = null` | Forecast + "New site" + low-confidence chip |
| Site closed that day | `site_closed = true` | Greyed day, no change in litres |
| Already full | `fill_pct = 100` | "Full" + urgent. Oil may already be overflowing |
| Range touches capacity | `overflow_risk = true` | Overflow-risk icon on that day |
| Name missing | `name = null` | "{type} #{site_id}", e.g. "Vidange #42" |
| Commune missing | `commune = null` | Hide the commune grouping or show "Unassigned" |
| Oily water (later) | `waste_type = oily_water` | Separate totals and separate colours. Never add to used oil |
| Simulated data | `data_origin = simulated` | "Simulated data" badge (demo) |

---

## 7. When the data changes

| Event | Effect |
|---|---|
| Night run (after the end of each day) | New snapshot for all sites, new `generated_at` |
| Collection recorded (C-03) | That site's forecast is recalculated within minutes: new last level, new fill rate |
| Owner updates level or activity (G-07) | That site recalculated *(planned; not in the prototype yet)* |
| Site profile changed (capacity, opening days, declared activity) | That site recalculated |
| New request | Readiness changes immediately; litres don't |

Frontend: refetch on page load and after the user records a collection or edits a site. No live push is needed for the demo.

---

## 8. Files available now

All in `ai/forecasting/bayes/` (Python 3.12 with numpy, pandas, scipy, scikit-learn, matplotlib):

| File | Use for the frontend |
|---|---|
| `output_alger/forecast_2026-11-15.json` | **Mock API response**: 260 sites, 7 days, real coordinates |
| `output_alger/sites.csv` | Site list with names, coordinates, types (for the map) |
| `output_alger/collections.csv` | One simulated year of collections (for history charts) |
| `output_alger/requests.csv` | One simulated year of requests |
| `output/example_sites.png`, `output/learning_curve.png`, `output/cold_start.png` | Reference charts |
| `export_forecast.py` | Regenerates the mock for any date: `python export_forecast.py alger 2026-12-01` |

Collection CSV columns: `site_id, date, reason (request|routine), status (collected|missed), collected_l, left_l, drum_was_full`.

Site coordinates come from OpenStreetMap (© OpenStreetMap contributors, ODbL). Credit OSM on any map that shows them. OSM misses many small garages, so the real number of sites will be higher.

---

## 9. Accuracy (for W-18 and the pitch)

Measured on simulated data, over a full simulated year:

| Model | Error (WAPE), 5 simulated cities | Error, 260 Algiers sites |
|---|---|---|
| Owner's declaration only (no learning) | 25.4% | 25.9% |
| Moving average of past collections | 17.6% | 15.6% |
| **Current model (M3)** | **15.8%** | **13.8%** |
| Best possible (knows the true rate) | 13.3% | 11.7% |

- The error drops from about 33% to about 17% in the first 3–4 weeks as collections come in. A flat start then a drop on the W-18 chart is normal.
- **These numbers prove the method works, not that it will be this accurate in reality.** The UI must not present them as real-world accuracy while `data_origin = simulated`.

---

## 10. Open points

| # | Question | Owner |
|---|---|---|
| 1 | Final API field names and paths | Backend + frontend |
| 2 | Commune per site (reverse geocoding or entered at registration) | Backend |
| 3 | Show the range to supervisors only, or to owners too? (Proposal: supervisors only) | Design |
| 4 | Arabic strings for reasons and states | Team |
| 5 | Owner level updates (G-07) feeding the forecast | Forecasting, next step |
| 6 | Oily-water forecast | Forecasting, later |
| 7 | How the route planner exposes "why this stop" (it uses these fields) | Route optimisation |
