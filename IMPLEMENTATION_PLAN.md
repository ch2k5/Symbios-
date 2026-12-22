# Implementation Plan

Requirements come from `project/01`–`09`. This file records what is built, what is tested and what is missing.

## 1. Technical assessment (22 December 2026)

| Finding | Consequence |
|---|---|
| The folder contained documents only, no code | New application, nothing to preserve |
| `10_consistency_review.md` does not exist | Contradictions are recorded in section 3 below |
| The enclosing git repository is the whole user folder and belongs to another project (`driving-quiz`) | Nothing is committed. This project needs its own repository |
| PostgreSQL is not available on this computer | SQLite by default, PostgreSQL through `DATABASE_URL` |
| No SMS, push or production map provider is chosen | See section 4 |

## 2. Stack

| Part | Choice | Why |
|---|---|---|
| Backend | Django REST Framework | Proposed in 09 |
| Database | SQLite locally, PostgreSQL by configuration | Runs without installation |
| Forecast | Averages, then a scikit-learn regression if it performs better | 09, section 6 |
| Routes | Google OR-Tools | Proposed in 09 |
| Frontend | React, TypeScript, Vite, Leaflet | Proposed in 09 |
| Mobile app | Phone-width area of the same web app (`/m`) | Technology was open in 09; follows the brief (00) |

## 3. Contradictions and assumptions

| ID | Issue | Resolution | Blocks? |
|---|---|---|---|
| IA-01 | 00 asks for 6 screens without sign-in; 01–09 describe 47 with sign-in | 01–09 are the source of truth. Build order follows 02 section 7. Demo mode adds one-tap sign-in | No |
| IA-02 | Demo city is open (OQ-14) | Eastern Algiers, in one data file | No |
| IA-03 | Baseline colour `#6B5B73` is too close to petrol for the two routes to be told apart | Changed after a computed check; see 08 | No |
| IA-04 | 09 stores each forecast; stock changes make stored forecasts stale | Production rates are stored, forecasts are calculated when read. The forecast is kept on each stop and collection for accuracy checks | No |
| IA-05 | Planning for today could start in the past | Routes always assume an 08:00 departure | No |
| IA-06 | Arabic labels need checking by native speakers (06, section 8) | Written, not reviewed | Before a pilot |

## 4. External services

| Service | Now | Needed before a pilot |
|---|---|---|
| SMS codes | Not connected. In demo mode the code is shown on screen, clearly labelled. Outside demo mode, sending is refused | A provider |
| Push notifications | Not connected. Notifications are listed inside the app | A provider |
| Map images | Public OpenStreetMap tiles | A provider or own server |
| Road distances | Calculated once with the public OSRM service (`backend/data/matrix.json`). A new site uses straight line plus 30%, shown as an estimate | Own OSRM server or a provider |
| Photo storage | None, photos are not built | A choice of storage |

All workshops, people, vehicles and past collections are **simulated**. A banner says so on every screen.

## 5. Features

Status: **Done**, **Partial**, **Not built**. Tests: **A** automated, **B** used in the browser, — none.

| Requirement | User story | Screen | Status | Tests | Known issues |
|---|---|---|---|---|---|
| FR-ACC-01 Owner sign-up by code | US-G-01 | M-03, M-04 | Partial | A, B | No SMS provider |
| FR-ACC-02 Staff accounts by administrator | US-A-01, US-C-01 | W-13, W-19 | Not built | — | Staff accounts exist in demo data only |
| FR-ACC-03 Sign in and out | US-C-01 | M-03, W-01 | Done | A, B | |
| FR-ACC-04 Role permissions | US-A-03 | All | Done | A, B | |
| FR-ACC-05 Arabic and French | US-G-03 | M-02, M-06 | Done | B | Arabic not reviewed (IA-06) |
| FR-ACC-06 Suspend an account | US-A-01 | W-19 | Partial | A | The server refuses suspended users, no screen |
| FR-ACC-07 Account recovery | US-G-16 | M-07, W-02 | Not built | — | |
| FR-SIT-01 to 04 Site profile | US-G-02, US-G-14 | G-01, G-08 | Done | A, B | |
| FR-SIT-05 Verify, reject, close | US-S-09 | W-12 | Done | A, B | |
| FR-REQ-01 to 05 Requests | US-G-04, 06, 07, 13 | G-03, G-04, G-05 | Done | A, B | |
| FR-REQ-06 Declared mixing | US-G-05 | G-03 | Done | A, B | |
| FR-REQ-07 Photo | US-G-05 | G-03 | Not built | — | |
| FR-REQ-08 Accept or decline a suggestion | US-G-11 | G-09 | Partial | A, B | A forecast visit is shown, and a request confirms it. Declining is not built |
| FR-REQ-09 All requests | US-S-08 | W-10 | Done | B | |
| FR-STK-01 to 04 Stock | US-G-08, 09, 10 | G-02, G-07 | Done | A, B | The reminder is on the home screen, not pushed |
| FR-TSK-01 to 05 Route of the day | US-C-02, 03, 04, 07 | C-01, C-02 | Done | A, B | The link to the navigation app was not tried on a phone |
| FR-TSK-06 Changes to a published route | US-C-11 | C-01 | Not built | — | A published route is cancelled and generated again |
| FR-TSK-07 Offline work | US-C-08 | C-01, C-09 | Done | A, B | Map images need a connection |
| FR-TSK-08 Report a problem | US-C-12 | C-08 | Not built | — | |
| FR-TSK-09 Summary and past routes | US-C-14 | C-06, C-07 | Partial | B | Short summary on C-01, no past routes |
| FR-COL-01, 02 Record or explain | US-C-05, 06 | C-03, C-04 | Done | A, B | |
| FR-COL-03 Problems, photo, refusal | US-C-09 | C-03, C-04 | Partial | A | No photo |
| FR-COL-04, 05 Receipt and answer | US-G-12 | G-06 | Done | A, B | |
| FR-COL-06 Corrections keep the original | US-C-13 | C-05, W-06 | Done | A, B | |
| FR-DEL-01 to 03 Drop-off | US-C-10 | C-05 | Done | A, B | |
| FR-FOR-01 to 04 Forecast | US-S-01 | W-07 | Done | A, B | |
| FR-FOR-05 Forecast accuracy | US-D-06 | W-07 | Done | B | Based on simulated collections |
| FR-ROU-01 to 06 Routes | US-S-02 to 05, US-D-04 | W-08, W-09 | Done | A, B | Always leaves at 08:00 (IA-05). Changing the crew means generating again |
| FR-ROU-07 Recalculate during the day | US-S-07 | W-09 | Not built | — | |
| FR-ROU-08 Manual route | US-S-04 | W-08, W-09 | Done | B | |
| FR-DSH-01, 02, 03, 06 Overview, log, map, site | US-D-01, 02, 03, US-S-10 | W-03 to 06, W-12 | Done | A, B | |
| FR-DSH-04 CSV export | US-D-05 | W-05 | Done | A, B | |
| FR-DSH-05 Results per collector | US-D-09 | W-14 | Not built | — | |
| FR-DSH-07 Benefits with assumptions | US-D-07 | W-09, W-18 | Partial | B | Fuel per route only |
| FR-DSH-08 Inactive sites | US-D-08 | W-11 | Done | B | A filter on Sites |
| FR-DSH-09 Follow today's routes | US-S-06 | W-03, W-09 | Done | B | |
| FR-MGT-01 to 03 Collectors, vehicles, facilities | US-A-01, 02 | W-13, W-15, W-16 | Not built | — | Demo data only |
| FR-MGT-04 Thresholds | US-A-04 | W-20 | Not built | — | Set in `core/services/rules.py` |
| FR-MGT-05 Audit log | US-A-05 | W-21 | Partial | — | Recorded, no screen |
| FR-NOT-01 to 03 Notifications | US-G-15 | M-05 | Done | A, B | In the app only |
| FR-NOT-04 Alerts | US-S-11 | W-03, W-17 | Partial | A, B | Listed on the overview, cannot be closed |
| FR-QLT-01 to 05 Waste type and quality | US-G-17, US-C-15, US-S-12, US-D-10 | G-03, C-03, W-06 | Done | A, B | Rules need a specialist's review |

Screens not built: M-01, M-07, G-09, C-06, C-07, C-08, W-02, W-13 to W-22. No menu or button leads to them.
Of these, W-13, W-15, W-16, W-18, W-19 and W-22 are **MVP** in 07: the MVP is not complete.

## 6. Quality checks (22 December 2026)

| Check | Result |
|---|---|
| Server tests | 45 pass |
| Types and production build | Pass |
| Lint | Warnings only, no errors |
| Arabic dictionary (`npm run check:arabic`) | 685 texts, none missing |
| Journey in the browser | Request, forecast, two routes, publish, collection, drop-off, correction, dispute |
| Offline | A collection and a missed stop recorded without a connection were sent later, in order. The production build opens with both servers stopped after one visit |
| Widths | 360 and 375 px (mobile screens), 768, about 700 and 1280 px (dashboard): no sideways scrolling on the pages opened |
| Accessibility | Dashboard and owner screens, in French: contrast, field labels, tab titles. Dashboard: headings, focus ring, dialog and Escape. Owner screens: targets of at least 44 px. **Not tested**: screen reader, collector screens |

Not measured: NFR-04 (3G loading), NFR-05 (50 sites, 5 trucks), NFR-06 (one year of data). Not tried: a real phone, PostgreSQL, HTTPS hosting.

## 7. Known limits

- The baseline is a simple rule (order of registration). It is not the current practice, which nobody has measured.
- The regression forecast exists but is not used: on simulated data its error is 5.34 L against 5.35 L for averages, below the 2% gain required to switch.
- Generating again replaces the drafts of the same day and waste type.
- Collector and vehicle holidays are not modelled.

## 8. Remaining work, in order

1. Management screens: collectors, vehicles, facilities, users (W-13, W-15, W-16, W-19), then reports and account (W-18, W-22).
2. SMS provider, hosting with HTTPS, map and distance services.
3. Review of the Arabic by native speakers, and of the quality rules by a specialist.
4. MVP+ screens: suggestions, problem reports, route changes, alerts.

Open decisions: legal basis and enforcing body, payment for oil, official list of workshops, sites that accept oily water.

## 9. Run it

Use two terminals.

```
cd backend
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt
.venv\Scripts\python manage.py migrate
.venv\Scripts\python manage.py seed_demo --yes      # deletes existing data
.venv\Scripts\python manage.py runserver
```

```
cd frontend
npm install
npm run dev
```

**Réinitialiser la démo**, in the top bar and on the start page, does the same as `seed_demo --yes`. It exists only in demo mode, needs no sign-in and deletes everything: keep `DEMO_MODE=0` with real data.

`seed_demo` also publishes a route for today for the demo collector. On a later day, `manage.py demo_today` creates that day's route and keeps the existing data.

Open http://localhost:5173 and pick a demo role. Tests: `python manage.py test core --parallel 4`.

| Variable | Use |
|---|---|
| `DJANGO_DEBUG=0`, `DJANGO_SECRET_KEY`, `DJANGO_ALLOWED_HOSTS` | Required outside this computer |
| `DEMO_MODE=0` | Removes one-tap sign-in and on-screen codes. Off by default when debug is off |
| `DATABASE_URL`, `CORS_ORIGINS`, `OSRM_URL`, `API_URL` | Optional |
