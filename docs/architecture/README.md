# Qatra — how the system is built

Implementation notes. The product specification is in `docs/01_*` … `docs/12_*`; where the two disagree, the
specification is the intent and this is the state.

What is still missing, and in what order to build it: [gaps.md](gaps.md).

## The shape of it

```
  workshop owner's phone      collector's phone            supervisor's browser
        /m (owner)              /m (collector)                  /w (dashboard)
            └──────────────┬──────────┴──────────────┬──────────────┘
                           │  one React + Vite app, REST + token
                           ▼
              ┌───────────────────────────────────────────┐
              │        Django REST API  (backend/)         │
              │  core/api        HTTP: one module per role │
              │  core/services   business rules, no HTTP   │
              │  core/models     the database              │
              └───────┬──────────────────────────┬────────┘
        HTTP, JSON    │ core/services/ai_client  │ SQL
     (in-process when │ AI_SERVICE_URL is empty) │
                      ▼                          ▼
        ┌────────────────────────────┐   SQLite (local) or
        │ FastAPI AI service (ai/)   │   PostgreSQL (Docker,
        │  /v1/forecast/fit          │   DATABASE_URL)
        │  stateless, no database    │
        └────────────────────────────┘
```

**Why two frameworks.** Django carries the product: accounts, permissions, transactions, migrations, the admin
rules. FastAPI carries the models: typed JSON in and out (Pydantic), validated at the door, stateless, scalable
on its own. The backend reaches the models only through `core/services/ai_client.py`, so the service can be moved,
replaced or scaled without touching the API the interface uses.

## Layers and the direction of dependencies

Dependencies point inwards only: `api → services → models`, and `services → ai`. Nothing in `ai/` imports Django,
so the models can be tested, benchmarked and reused on their own.

| Layer | Where | Holds | Must not |
| --- | --- | --- | --- |
| Interface | `frontend/src/web`, `frontend/src/mobile` | Screens, one folder per device | Hold business rules (the phone repeats a few checks only because it works offline) |
| Shared UI | `frontend/src/ui`, `frontend/src/lib` | Design kit, API client, labels, i18n (French, Arabic) | Know about pages |
| HTTP | `backend/core/api` | Permissions (`access.endpoint`), input checking, response shapes | Compute stock, routes or forecasts |
| Domain | `backend/core/services` | Stock and readiness (`stock`), forecast choice (`forecast`, `bayes`), planning (`plan`, `routing`), quality, handover codes | Read the request object |
| Data | `backend/core/models.py` | Tables and their invariants | |
| Models | `ai/` | Forecasting and route optimisation, plain Python | Import Django |

Errors cross every layer as a **code**, never a sentence (`core/errors.Problem`). The interface turns the code into
French or Arabic (`frontend/src/lib/labels.ts`, `ar.ts`).

## The AI service

`ai/service/app.py` (FastAPI) serves the Bayesian forecast: `POST /v1/forecast/fit` takes the drum history of a
group of workshops and returns one fitted forecast per workshop; `GET /health`. The JSON contract is written once,
in `ai/forecasting/bayes/wire.py`, and imported by both sides. With `AI_SERVICE_URL` set the backend calls the
service; empty (the default on a laptop), it runs the same code in-process, and a service that does not answer
falls back the same way, with a warning in the log. `core/tests/test_ai_service.py` checks that both paths give
identical forecasts. Route optimisation is the next model to move behind the service; for now it runs in-process.

| Model | Entry point | Called from |
| --- | --- | --- |
| Bayesian stock forecast | `ai/service` → `ai/forecasting/bayes/engine.py: fit()` | `core/services/ai_client.py` via `core/services/bayes.py` |

| Model | Entry point | Called from |
| --- | --- | --- |
| Boosting forecast | `ai/forecasting` (`trained.joblib`) | `core/services/future.py` |
| Route optimisation | `ai/route_optimization` | `core/services/plan.py` (and `core/api/live.py`, which scores a manual assignment with `value()`: the one place the HTTP layer calls a model directly) |

`core/services/forecast.py` tests the moving average, boosting and the Bayesian model on held-out days and keeps
the most accurate. The API returns, for each workshop, the expected litres, an 80 % range (`low`, `high`),
`overflow_risk`, a `confidence` (high, medium, low) and the `basis` it rests on (learned from N pickups, or the
typical value for that kind of workshop). See [12 — Forecasting](../12_forecasting_technical_description.md).

## Handover codes (QR)

The owner's phone shows a QR code and the same proof as six digits (`GET /api/owner/handover`, screen
`/m/handover`). The collector scans it or types the digits in *Noter la collecte*; the collection is then
confirmed at once, instead of waiting up to 48 hours for the owner's answer.

- `QATRA.v1.<site>.<window>.<signature>`: HMAC-SHA256 with the server secret, so a phone can neither forge nor
  extend one. It names a site, not a request, because many stops are planned from the forecast with no request.
- A code changes every 2 minutes and the previous one is still accepted. It is checked against the time of the
  collection, so a collector who scanned offline is accepted when the phone sends the queued record later.
- Six digits are guessable without a limit: 5 wrong tries per stop, then only the QR.
- A wrong code writes nothing, so the collector can try again. Tests: `backend/core/tests/test_handover.py`.

## Collectors who sign up with their own truck

Ported from the FastAPI prototype (`siteowner` / `collector` tables, `requests` review queue), mapped onto this
data model instead of adding parallel tables:

- On the phone, an unknown number can open a workshop account (as before) or **apply as a collector**: first name,
  last name and licence plate. The application travels with the sign-in code, so nothing is created until the code
  is valid, and a mistake in the form does not burn the code.
- Plates are Algerian civil plates (serial, category and year, wilaya), stored as `12345-116-16`, unique.
- The account exists at once (`User.review = awaiting`), so the phone shows a waiting screen that polls `/api/me`;
  every collector endpoint answers `under_review` until a decision (`core/access.endpoint`).
- A supervisor decides on `/w/collectors` (`GET /api/gov/collectors`, `POST /api/gov/collectors/<id>`). Accepting
  adds the collector's truck to the fleet under its plate, with the capacity the supervisor enters; that truck is
  then given to this collector first (`pickup.free_vehicle`). Refusing needs a reason, which the collector reads.
- Collectors made by an employer (and the demo ones) have no review and work at once.

Demo doors: the start page has *Nouveau collecteur*, which creates an applicant in one tap; the seeded data has two
applicants waiting, so the supervisor's page is never empty.

## Collections: from request to receipt

The prototype's *commission* is this system's **request**: the owner posts litres (`POST /api/owner/requests`),
every collector sees open requests near their route (`GET /api/collector/requests`, refreshed every 4 s), and
taking one is first-come: the request is locked inside a transaction and a second collector gets `already_taken`
(the prototype's 409 *"Another collector took this one first."*). It then becomes a stop on the collector's route,
is collected, and the owner gets a receipt, confirmed at once by the QR handover or later by the owner.

## Where this came from

Two implementations were built in parallel. This one (Django + the React app) is the deliverable. A FastAPI +
Expo prototype is kept in [`archive/fastapi-prototype`](../../archive/fastapi-prototype/) with its own documentation.
From it were ported: the **QR handover** (finished: there the ticket was issued but never checked), **collector
sign-up with licence plate and supervisor review**, and **FastAPI as the AI service**. Its phone-code sign-in and
the first-come claim of a collection already existed here. Not ported yet, on purpose:

| Prototype feature | Why not, for now |
| --- | --- |
| PostgreSQL primary + read replica, RabbitMQ, Celery | One database and synchronous work are enough at hackathon scale. PostgreSQL is used in Docker; a replica can be added through Django database routers without touching the API |
| WebSocket live board | The dashboard and the collector list refresh by polling, which also works on poor mobile networks |
| Expo push notifications | Notifications are stored and shown in the app (`/api/notifications`); push needs a native build |
| PostGIS distance queries | Distances come from a stored road matrix (OSRM) with a straight-line fallback; PostGIS fits once sites number in the thousands |
