# Gaps: what is built, what is left

For whoever continues the backend. It compares three things:

1. the FastAPI prototype and its documentation (now in [`archive/fastapi-prototype/docs/`](../../archive/fastapi-prototype/docs/)),
2. the product specification (`docs/01` … `docs/12`),
3. what runs today (`backend/`, `ai/`, `frontend/`).

Status: **Done** · **Done differently** (same need, other design, with the reason) · **Not built**.

State on 23 December 2026: 87 backend tests pass (`python manage.py test core`), `manage.py check --deploy` is
clean apart from the optional HSTS preload.

## 1. The system today, in one paragraph

One backend (Django REST, `backend/`) serves every screen of the one interface (`frontend/`: web dashboard
`/w`, phone app `/m`). The models live in `ai/`, and the forecast is served by a **FastAPI AI service**
(`ai/service/app.py`) that the backend calls through `core/services/ai_client.py` (in-process when
`AI_SERVICE_URL` is empty). One database: SQLite on a laptop, PostgreSQL in Docker. Why Django kept the product
and FastAPI took the AI: [README.md](README.md#the-shape-of-it). Data model: `backend/core/models.py`.

How the prototype's names map onto this one:

| Prototype | Here | Note |
| --- | --- | --- |
| `siteowner`, `collector` tables | `User` with `role` | One account table; a collector's plate and review are columns on `User` |
| `requests` (review queue) | `User.review` (collectors), `Site.status` (workshops) | `awaiting → accepted/rejected`, and `awaiting → verified/rejected/closed` |
| `phone_verification` | `LoginCode` | Code stored hashed, 5 attempts, 5 minutes |
| `location` | `Site` | One site per owner account; `lat`/`lng` floats, no PostGIS |
| `commission` | `Request` → `Stop` → `Collection` | `onhold`=`submitted`, `accepted`=`planned`/`on_the_way`, `finished`=`collected`, `cancelled`, plus `not_collected` |
| `notification` | `Notification` | Shown in the app; no push |
| `device_token` | — | Not built (push) |
| JWT bearer | DRF token (`Authorization: Token …`) | |
| `X-Admin-Token` | Government sign-in, email + password (`/api/auth/sign-in`) | Real accounts and roles: supervisor, decision-maker, administrator |

## 2. The prototype's API, endpoint by endpoint

Paths here are under `/api/`. Full list: `backend/core/urls.py`.

### Health

| Prototype | Status | Here |
| --- | --- | --- |
| `GET /health` (primary, replica, broker) | **Not built** | Only the AI service has `GET /health`. See task T1 |

### Accounts — `/auth`

| Prototype | Status | Here |
| --- | --- | --- |
| `POST /auth/signup` (owner or collector, plate) | **Done differently** | `POST auth/code`, then `POST auth/verify` with `create: true`, and for a collector `role`, `first_name`, `last_name`, `licence_plate`. Nothing is created before the code is valid |
| `POST /auth/login` | **Done** | `POST auth/code` |
| `POST /auth/resend` | **Done** | `POST auth/code` again, after 30 s (`RESEND_AFTER`) |
| `POST /auth/verify` | **Done** | `POST auth/verify` → `{token, user}` |
| `GET /auth/me` (works while under review) | **Done** | `GET me`; includes `licence_plate`, `review`, `review_reason` |
| `PUT/DELETE /auth/push-token` | **Not built** | Push is deferred (task T8) |
| 5 code sends per number per hour | **Not built** | Only 30 s between sends and 30 sign-in calls per minute per IP. Task T2 |
| SMS backend `console` / `null`, one place to add a gateway | **Done differently** | Demo mode shows the code on screen; outside demo `auth/code` answers `sms_unavailable` (503). No gateway adapter. Task T3 |
| Collector licence plate, unique | **Done** | Algerian plate checked (serial 5–6 digits, category and year 3, wilaya 01–69), stored `12345-116-16`, unique |

### Sites — `/locations`

| Prototype | Status | Here |
| --- | --- | --- |
| List, create, read, update, delete several sites per owner | **Done differently** | One site per owner account: `GET/POST/PATCH owner/site`. The screens (G-02 home, G-03 request) assume one workshop per phone. Several sites per owner would touch every `owner/*` endpoint and the phone app: needs a product decision first |
| Coordinates checked against Algeria | **Done** | Checked against the service area (`core/places.py`), stricter |
| `google_place_id` | **Not built** | Not needed: map pins and OpenStreetMap |

### Collections — `/commissions` (owners)

| Prototype | Status | Here |
| --- | --- | --- |
| `GET /commissions` | **Done** | `GET owner/requests` |
| `POST /commissions` `{location_id, volume}` | **Done** | `POST owner/requests` `{waste_type, litres, mixing, note}`; one open request per liquid |
| `GET/PATCH/DELETE /commissions/{id}`, 409 once taken | **Done** | `owner/requests/<id>`; `request_locked` (409) once the collector is on the way |
| `POST /commissions/{id}/qr` (ticket, never checked) | **Done, and finished** | `GET owner/handover`: QR + 6 digits per site, renewed every 2 min, **checked** when the collector records the collection (`core/services/handover.py`, tests in `test_handover.py`) |

### Finding work — `/collector`

| Prototype | Status | Here |
| --- | --- | --- |
| `GET /collector/available` with `lat`, `lng`, `radius_km`, `min_volume`, `max_volume` | **Done differently** | `GET collector/requests?waste=`: ranked by the route optimiser (distance from the collector's route, room left in the truck, waiting time), refreshed every 4 s by the phone. No radius or volume filters. Task T6 if wanted |
| `POST /collector/commissions/{id}/accept`, first wins, 409 | **Done** | `POST collector/requests/<id>/take`: row lock in a transaction; the loser gets `already_taken` (409). The owner is notified (`planned`) |
| `GET /collector/commissions/{id}/route` (OSRM, straight-line fallback) | **Done** | The route and its road geometry come with `GET collector/today`; stored road matrix, fallback ×1.3 marked as an estimate |
| `GET /collector/mine` | **Done** | `GET collector/today` |
| Recording the collection, `finished` | **Done** (not in the prototype) | `POST collector/stops/<id>/collect`, with quality checks, partial emptying, offline queue, optional handover code |

### Live board — WebSocket

| Prototype | Status | Here |
| --- | --- | --- |
| `WS /ws/collector/available`, snapshots, ping | **Not built** | Polling every 4 s (collectors) and 8 s (control room). Task T9 |

### Review console — `/admin`

| Prototype | Status | Here |
| --- | --- | --- |
| `GET /admin/requests` (filters, paging) | **Done differently** | Collectors: `GET gov/collectors?review=` (web page `/w/collectors`). Workshops: `GET gov/sites?status=`. **No paging** on any government list. Task T5 |
| `GET /admin/requests/counts` | **Not built** | The page counts on the client. Small, part of T5 |
| `GET /admin/requests/{id}` | **Done** | `GET gov/sites/<id>`; collectors are shown in full in the list |
| `POST /admin/requests/{id}/decision` (+ push) | **Done** | `POST gov/collectors/<id>` (accepting adds the truck to the fleet with a capacity), `POST gov/sites/<id>` for workshops. The applicant gets an in-app notification, not a push |

### Background tasks

| Prototype | Status | Here |
| --- | --- | --- |
| Celery worker + beat, RabbitMQ, Flower, `GET /tasks/{id}` | **Not built** | Work is synchronous. Task T10 |

### Infrastructure

| Prototype | Status | Here |
| --- | --- | --- |
| PostgreSQL primary + hot-standby replica | **Not built** (replica) | PostgreSQL in Docker, one instance. Task T10 |
| PostGIS (`ST_DWithin`, `ST_Distance`) | **Not built** | Distances from a stored OSRM road matrix (`backend/data/matrix.json`). Task T11 |
| Alembic migrations (were missing) | **Done** | Django migrations `0001` … `0005` |
| Automated tests (were missing) | **Done** | 87 tests: API, rules, planning, handover, collector sign-up, AI service contract |
| Arabic (was missing) | **Done** | Every text in French and Arabic; `pnpm run check:arabic` |

## 3. The product specification: what is still missing

From `IMPLEMENTATION_PLAN.md` section 5, updated. MVP items first.

| Requirement | Screen | Status | Note |
| --- | --- | --- | --- |
| FR-ACC-02 Staff accounts made by the administrator | W-13, W-19 | **Partial** | `/w/collectors` reviews self-registered collectors. Creating a staff collector, editing or suspending one, and W-19 (users and access) are not built. Task T4 |
| FR-MGT-01 to 03 Vehicles and facilities | W-15, W-16 | **Not built** | Demo data only; an accepted collector's truck is added automatically. Task T4 |
| W-18 Reports, W-22 My account | W-18, W-22 | **Not built** | CSV export of collections exists (`gov/collections.csv`) |
| FR-ACC-07 Account recovery, Help | M-07, W-02 | **Not built** | |
| FR-REQ-07 Photo with a request | G-03 | **Not built** | Needs file storage |
| FR-REQ-08 Decline a suggested visit | G-09 | **Partial** | Shown; declining not built |
| FR-TSK-06 Change a published route | C-01 | **Not built** | Cancelled and generated again instead |
| FR-TSK-08 Collector reports a problem | C-08 | **Not built** | |
| FR-ROU-07 Recalculate during the day | W-09 | **Not built** | |
| FR-DSH-05 Results per collector | W-14 | **Not built** | |
| FR-MGT-04 Thresholds editable | W-20 | **Not built** | Constants in `core/services/rules.py` |

## 4. Tasks, in order

Each task says where the code goes and when it is done. Keep the conventions in section 5.

**T1 — Health endpoint.** `GET /api/health`, no sign-in: database reachable (one query), AI service reachable
when `AI_SERVICE_URL` is set, each reported separately (`{"database": "ok", "ai": "ok"|"off"|"down"}`), 503 if the
database is down. Use it in `docker-compose.yml` as the backend healthcheck. *Done when:* a test covers database
down (mock) and AI off.

**T2 — Hourly cap on codes.** At most 5 `auth/code` per phone number per hour (prototype `NFR-01`). `LoginCode`
keeps one row per number; add a send counter or a small `CodeSend` table. Error code `too_many_codes` (429), with
French and Arabic text in `frontend/src/lib/labels.ts` and `ar.ts`. *Done when:* the 6th send in an hour is refused
in a test.

**T3 — SMS gateway adapter.** One function `send_sms(phone, text)` in `core/services/sms.py`, chosen by setting
`SMS_BACKEND` = `demo` (today's behaviour), `console` (log), or a real provider. `auth/code` calls it instead of
refusing outside demo mode. Never log the code when the backend is real. *Done when:* tests cover `demo` and
`console`, and a provider can be added without touching `account.py`.

**T4 — Management screens W-13 (full), W-15, W-16.** Government endpoints to list, add, edit and deactivate staff
collectors, vehicles and facilities (`gov/collectors` already lists collectors). Administrator and supervisor
only, every change written with `audit()`. The frontend teammate builds the pages from the existing kit; agree on
the response shapes with them first. *Done when:* each endpoint has a permission test and a validation test.

**T5 — Paging and counts on government lists.** `?limit=&offset=` (default 50, max 200) returning
`{items, total, limit, offset}` on `gov/requests`, `gov/collections`, `gov/sites`, `gov/collectors`, plus
`gov/collectors/counts`. This changes response shapes: change the frontend pages in the same commit.

**T6 — Optional filters on the collector list.** `radius_km`, `min_litres`, `max_litres` on
`collector/requests`, applied before ranking. Only if collectors ask for it: the ranking already weighs distance
and room in the truck.

**T7 — Route optimisation behind the AI service.** Add `POST /v1/routes/...` to `ai/service/app.py` for the calls
made in `core/services/plan.py` (`rank`, `plan`, `shortest`), with a JSON contract next to the code (as
`ai/forecasting/bayes/wire.py` does for the forecast), and route `plan.py` through a client with the same
in-process fallback as `core/services/ai_client.py`. *Done when:* a test shows both paths give the same plan.

### Later, after the demo (the prototype had them; not needed at hackathon scale)

**T8 — Push notifications.** `PUT/DELETE me/push-token`, a `DeviceToken` table, sending when a `Notification` is
created. Needs a native app or web push; the phone app is a web app today.

**T9 — Live board over WebSocket.** Django Channels, whole snapshots (never diffs), the same filters as
`collector/requests`. Keep polling as the fallback for poor networks.

**T10 — Background jobs and a read replica.** Celery (RabbitMQ or Redis) for notifications and forecast
recalculation; a database router sending read-only government lists to a replica. Keep owner reads on the primary
(the prototype's reasoning: an owner must see what they just saved).

**T11 — PostGIS.** Only when sites number in the thousands: `PointField` on `Site`, distance filters in SQL. The
road matrix stays for travel times.

## 5. Conventions to keep

- **Layers:** `core/api` (HTTP, permissions with `access.endpoint`) → `core/services` (rules, no request object)
  → `core/models`. Nothing in `ai/` imports Django.
- **Errors are codes**, raised as `Problem("code", status, field=...)`. The interface translates them: add every
  new code to `frontend/src/lib/labels.ts` (French) and `ar.ts` (Arabic); `pnpm run check:arabic` must pass.
- **A schema change is a migration** (`python manage.py makemigrations`), committed with the code.
- **Every endpoint gets tests** in `core/tests/`; run `python manage.py test core` before pushing.
- **Do not change the interface's look.** New screens use the existing kit (`frontend/src/ui/kit.tsx`) and tokens
  (`frontend/src/tokens.css`); agree on screens with the frontend teammate.
- **Demo mode must keep working:** the demo buttons on the start page and `seed_demo` are how the jury tries the
  system. New features need demo data in `core/management/commands/seed_demo.py`.

Run everything: [README.md](../../README.md). Architecture: [README.md](README.md).
