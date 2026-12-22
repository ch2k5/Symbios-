# Qatra — app stack

| Path       | What it is                                                              |
| ---------- | ----------------------------------------------------------------------- |
| `website/` | React 19 + TypeScript (Vite), built to static files and served by nginx  |
| `mobile/`  | React Native 0.88 + TypeScript (Expo), iOS / Android                     |
| `backend/` | FastAPI + SQLAlchemy 2, phone auth, Celery tasks                         |
| `infra/`   | Postgres primary-init and hot-standby scripts, RabbitMQ config           |

> **Note on "React Native for the website":** React Native targets mobile. The
> website is plain React (same component model, same TypeScript), built by Vite
> and served by nginx — which is what the nginx requirement implies. If you
> want one shared codebase across web and native, the website can be swapped
> for `react-native-web` / Expo Web.

## Services

| Service            | Image                        | Host port       | Role                                      |
| ------------------ | ---------------------------- | --------------- | ----------------------------------------- |
| `web`              | `symbios-web:local` (nginx)  | `8082` → 80     | Serves the built SPA, proxies `/api`      |
| `backend`          | `symbios-backend:local`      | `8000`          | FastAPI (uvicorn)                         |
| `worker`           | same image                   | —               | `celery worker`                           |
| `beat`             | same image                   | —               | `celery beat` (periodic tasks)            |
| `flower`           | same image                   | `5555`          | Queue dashboard (profile `tools`)         |
| `rabbitmq`         | `rabbitmq:4-management`      | `5672`, `15672` | Broker + management UI                    |
| `postgres-primary` | `postgres:17`                | `5432`          | **Read-write** instance                   |
| `postgres-replica` | `postgres:17`                | `5433`          | **Read-only** streaming hot standby       |

Requests go: browser → nginx → `/api` → backend → Postgres / RabbitMQ. The
mobile app talks to the backend directly.

### The two Postgres instances

They are a real primary/standby pair, not two independent databases.

- `postgres-primary` starts with `wal_level=replica` and a physical replication
  slot. `infra/postgres/primary/10-replication.sh` runs once on first boot to
  create the `replicator` role, the slot, and the `pg_hba.conf` entry.
- `postgres-replica` runs `infra/postgres/replica/entrypoint.sh`: on an empty
  data directory it clones the primary with `pg_basebackup -R`, then starts
  Postgres with `hot_standby=on`. It serves `SELECT`s and the **server itself**
  rejects writes (`cannot execute INSERT in a read-only transaction`), so the
  read-only guarantee does not depend on the application behaving.

The backend keeps two SQLAlchemy engines (`app/db.py`) and routes by intent:
`get_db` → primary for writes, `get_read_db` → replica for reads. Celery tasks
do the same.

Replication lag is real. A row written and immediately re-read may be a few
milliseconds behind, so read your own writes off the primary when it matters.

## API

Phone sign-up and sign-in for the mobile app. There is no password: the user
proves the number with a one-time code (FR-ACC-01, US-G-01).

| Method | Path | Instance | Notes |
| --- | --- | --- | --- |
| `GET` | `/health` | both | Probes primary, replica, broker |
| `POST` | `/auth/signup` | primary | Creates the account **inactive**, sends a code |
| `POST` | `/auth/login` | primary | Sends a code to a known number |
| `POST` | `/auth/resend` | primary | Same, subject to the resend window |
| `POST` | `/auth/verify` | primary | Code → bearer token + account |
| `GET` | `/auth/me` | primary | The account and its review state |
| `GET` | `/admin/requests` | replica | Accounts awaiting review |
| `POST` | `/admin/requests/{id}/decision` | primary | Accept or reject |
| `GET` | `/tasks/{task_id}` | — | Celery state + result |

`/admin/*` needs the `X-Admin-Token` header. It stands in for government
sign-in (email + password on the web, A-10), which is not built.

### The account lifecycle

```
POST /auth/signup
   → siteowner | collector row, is_active = false
   → requests row, status = "reviewed"
   → Celery: notify_new_account   (writes a notification row)
   → one-time code

POST /auth/verify  → bearer token. The app shows "under review".

POST /admin/requests/{id}/decision
   accepted → is_active = true    → the app shows Home
   rejected → is_active stays false, the reason is shown to the user
```

### One-time codes

Six digits, expiring after 5 minutes, with 5 wrong attempts allowed, one send
per minute and at most 5 per hour. Only an HMAC of the code is stored.

There is **no SMS gateway**. `SMS_BACKEND=console` logs the code, and with
`DEBUG=true` the API also returns it as `debug_code` so the app can display it
while developing. Replace `backend/app/sms.py` with a real provider before
launch and set `OTP_EXPOSE_IN_RESPONSE=false`.

### Phone numbers

`05`, `06` or `07` followed by 8 digits. `+213…`, `00213…` and `213…` are
accepted and normalised to the national form `0XXXXXXXXX`, which is what gets
stored. Landlines are rejected, because sign-in needs SMS. The rules live in
`backend/app/phone.py` and are mirrored in `mobile/src/phone.ts`.

Validation errors come back as
`{"detail": "...", "fields": {"phone_number": "..."}}`, so each message lands
on its own field in the form.

## Testing it locally

### 1. Start the database, broker, API and web server

```powershell
cd app
```

```powershell
Copy-Item .env.example .env
```

```powershell
docker compose up -d --build
```

The first run takes a few minutes: it pulls Postgres, RabbitMQ and nginx,
builds the backend and website images, and the replica clones the primary.

```powershell
docker compose ps
```

Everything should say `healthy` (`beat` has no health check and just says
`Up`). If something does not:

```powershell
docker compose logs -f backend worker postgres-replica
```

Confirm the API sees both databases and the broker:

```powershell
curl http://localhost:8000/health
```

Expect `{"status":"ok","database":"ok","replica":"ok","broker":"ok"}`.

What you now have:

| | Address |
| --- | --- |
| API + Swagger | http://localhost:8000/docs |
| Web server (nginx) | http://localhost:8082 |
| RabbitMQ management | http://localhost:15672 |
| Postgres read-write | `localhost:5432` |
| Postgres read-only | `localhost:5433` |

If a port is already taken, change it in `.env` and run `docker compose up -d`
again. Nothing else needs editing: compose threads `WEB_PORT` through to the
CORS origins too.

`WEB_PORT` defaults to **8082** rather than 8080, because 8080 is the single
most contended port on a developer machine — on this one it belongs to another
project's nginx. Find the culprit with
`docker ps --filter publish=8080` or
`Get-NetTCPConnection -State Listen -LocalPort 8080`.

### 2. Start the mobile app

```powershell
cd app/mobile; npm install
```

```powershell
npm start
```

Press `a` for an Android emulator, `i` for an iOS simulator, or scan the QR
code with Expo Go on a real phone.

The app finds the API by itself: it asks Expo which machine served the bundle
and uses port 8000 there. Set `EXPO_PUBLIC_API_URL` only to override that.

A **physical phone** also needs Windows Firewall to allow inbound TCP 8000,
otherwise the connection is dropped and the app says it cannot reach the
address:

```powershell
New-NetFirewallRule -DisplayName "Qatra dev API 8000" -Direction Inbound -Protocol TCP -LocalPort 8000 -Profile Private -Action Allow
```

Emulators and simulators are unaffected: their traffic goes through loopback.

To look at the screens in a desktop browser instead:

```powershell
cd app/mobile; npx expo start --web --port 19006
```

Port 19006 is already allowed in the backend's `CORS_ORIGINS`.

### 3. Walk through sign-up

1. **Create an account** — choose Site owner or Collector, fill in the names
   and an Algerian number such as `07 70 11 22 33`. A collector also needs a
   licence plate.
2. **Enter the code** — no SMS is sent. The code is shown on the screen in
   development, and is also in the logs:

   ```powershell
   docker compose logs backend | Select-String "your Qatra code"
   ```

3. You land on **"Your account is under review"**. That is correct:
   `is_active` is false until somebody accepts it.

### 4. Activate the account

See who is waiting:

```powershell
curl -H "X-Admin-Token: dev-admin-token" "http://localhost:8000/admin/requests?status=reviewed"
```

Accept one, using its `user_id`:

```powershell
curl -X POST http://localhost:8000/admin/requests/PASTE-USER-ID/decision -H "Content-Type: application/json" -H "X-Admin-Token: dev-admin-token" -d '{\"status\":\"accepted\"}'
```

Or reject it — a reason is required:

```powershell
curl -X POST http://localhost:8000/admin/requests/PASTE-USER-ID/decision -H "Content-Type: application/json" -H "X-Admin-Token: dev-admin-token" -d '{\"status\":\"rejected\",\"reason\":\"Site address could not be confirmed.\"}'
```

The same thing is easier from Swagger at http://localhost:8000/docs.

Back in the app, press **Check again**. An accepted account goes to Home; a
rejected one shows the reason.

### 5. Sign in again

Sign out, choose **Sign in**, enter the same number and use the new code. Note
the one-code-per-minute limit: asking again too soon shows "Wait Ns before
asking for a new code."

### Looking at the data

```powershell
docker compose exec postgres-primary psql -U symbios -d symbios -c "SELECT phone_number, first_name, is_active FROM collector;"
```

```powershell
docker compose exec postgres-primary psql -U symbios -d symbios -c "SELECT * FROM requests;"
```

```powershell
docker compose exec postgres-primary psql -U symbios -d symbios -c "SELECT kind, body FROM notification;"
```

That last table is written by the Celery worker, so it also proves the queue
works. The optional dashboard:

```powershell
docker compose --profile tools up -d flower
```

### Checking replication

```powershell
docker compose exec postgres-primary psql -U symbios -d symbios -c "SELECT client_addr, state, sync_state FROM pg_stat_replication;"
```

```powershell
docker compose exec postgres-replica psql -U symbios -d symbios -c "INSERT INTO collector (id, phone_number, first_name, last_name, is_active) VALUES (gen_random_uuid(), '0700000000', 'x', 'y', false);"
```

The second must fail with a read-only transaction error.

### Starting over

```powershell
docker compose down -v
```

`-v` drops the volumes, so the next start gives you an empty database and the
replica clones the primary again.

### Running the backend without Docker

```powershell
cd app/backend; python -m venv .venv; .venv\Scripts\Activate.ps1; pip install -r requirements.txt
```

```powershell
docker compose up -d postgres-primary postgres-replica rabbitmq
```

```powershell
uvicorn app.main:app --reload
```

```powershell
celery -A app.celery_app.celery_app worker --loglevel=info
```

Copy `backend/.env.example` to `backend/.env` and point the URLs at
`localhost:5432`, `localhost:5433` and `localhost:5672`.

### Running the website without Docker

```powershell
cd app/website; npm install; npm run dev
```

Vite proxies `/api` to `VITE_PROXY_TARGET` (default `http://localhost:8000`).

## Not included

- **Migrations.** Tables are created with `Base.metadata.create_all()` on
  backend startup. Add Alembic before anything ships.
- **An SMS gateway.** Codes are logged, not sent.
- **Government sign-in** (A-10) and the supervisor screens. `/admin/*` with a
  shared token stands in for them.
- **The rest of `schema.dbml`**: `location` (needs PostGIS) and `commission`.
  Only what sign-up and sign-in need is modelled so far.
- **Arabic and French.** The app is English-only, so Noto Sans Arabic is not
  loaded yet.
- **Mobile is not containerised.** A React Native app builds to an `.ipa` or
  `.apk` via EAS or Xcode/Gradle; there is nothing meaningful to containerise.
- **TLS, rate limiting at the edge.** nginx terminates plain HTTP.

## The console (website)

Open http://localhost:8082. It asks for the admin token — `ADMIN_TOKEN` from
`.env`, `dev-admin-token` by default. It is kept in sessionStorage, so it is
gone when the tab closes and is never built into the bundle. This stands in for
government email + password sign-in (A-10), which is not built yet.

Two tabs:

- **Overview** — counts per status and stack health.
- **Account requests** — every site owner and collector who signed up.
  Sub-tabs filter by status (Awaiting review / Enabled / Disabled / All);
  there is also a search box (name or phone number), a role filter, sortable
  columns and paging. The filters live in the URL, so a view can be shared and
  the back button returns to it.

Clicking a row opens that person's page with everything on file. From there:

- **Enable account** — `is_active` becomes true and they can sign in.
- **Disable account** — `is_active` becomes false. A reason is required and is
  shown to them in the app.

Either decision queues a Celery task that writes an in-app notification and
sends a push notification to every device registered to that account.

### Push notifications

`PUSH_BACKEND` in `.env` controls delivery: `console` (the local default) only
logs, `expo` really sends through `https://exp.host`.

Push cannot be tested in Expo Go: Expo removed remote notifications from Expo
Go in SDK 53, and the token request needs an EAS project id. Until you run
`eas init` and make a development build (`npx expo run:android`), the app
registers no token and falls back to re-checking every 15 seconds while an
account is under review — so the under-review screen still moves to Home or to
the rejection screen on its own, just not instantly.

## Sites and collections (site owners)

A site owner signs in and gets two things on the home screen.

**Your sites** — the places oil is collected from. Adding one opens a map:
move the map until the fixed pin sits on the entrance, the way Google Maps
works. The address is filled in from the map where the device can reverse
geocode, and can be corrected by hand. Sites can be edited and removed; a site
with a collection in progress, or any past collection, refuses deletion rather
than taking the history with it.

Coordinates are stored as a PostGIS `GEOGRAPHY(Point, 4326)` column, as
schema.dbml asks, so distance and routing queries will work later. Both
Postgres containers therefore run `postgis/postgis:17-3.5` rather than plain
`postgres:17`.

**Collections** — a commission names one of your sites and a volume in litres,
and starts `onhold`. While it is on hold it can be edited or withdrawn. Once a
collector accepts it, both are refused: the volume a collector agreed to must
not move under them.

### The collection code

Opening a commission that is still on hold shows a QR code, and only there —
not on the home screen and not in the list. The owner shows it to the collector
at the site.

The code is ephemeral. The server signs `commission id + expiry + nonce` with
`JWT_SECRET` and returns it; it carries nothing secret, cannot be forged or
have its expiry extended, and lapses after `QR_TTL_SECONDS` (120 by default).
The screen asks for a fresh one a few seconds before each lapses, and drops it
entirely when the screen is left.

The scanning half belongs to the collector app, which is not built yet.
`app/backend/app/qr.py` already exposes `read()` for it to verify a scan.

### Map notes

`react-native-maps` is included in Expo Go, so the picker needs no API key for
development. A store build does need a Google Maps key — see
`androidGoogleMapsApiKey` in the react-native-maps config plugin.

It has no web build at all, so `MapPicker.web.tsx` stands in for the browser
using Leaflet and OpenStreetMap tiles. That is a development convenience only;
OSM rate-limits anonymous clients, so tiles there are sometimes slow or blank.
The phone uses the real map.

Google Places is not wired up: `google_place_id` stays null when a pin is
dropped, and the column is kept unique so the same place cannot be added twice
once Places search exists.

## Finding work (collectors)

A signed-in collector taps **Find collections** and gets a live board of open
collections near them, nearest first. Each row shows the volume in litres and
the distance, because those are the two things that decide whether a job is
worth taking.

**It is live.** The board holds a WebSocket to `/ws/collector/available`. When
a site owner posts a collection, or another collector claims one, the server
pushes a fresh snapshot and the list changes on its own — no pull to refresh,
though pulling still works. The dot under the title says whether the
connection is up; if it drops, the app reconnects with a widening delay and
says so rather than showing a stale list as if it were live.

Snapshots are whole lists, not patches. The data is small, and a client that
mis-applied a patch would show a job that is already gone — which is the one
failure that actually costs a collector a drive.

**Filters** are distance (5 / 10 / 25 / 50 km) and volume (any, under 20 L,
20–50 L, over 50 L). They are applied in PostGIS on the server, so the phone
never downloads jobs it is not going to show. `ST_DWithin` does the distance
filter so the spatial index is used.

**Accepting** is a single conditional `UPDATE`: the first collector to match
the row while it is still on hold and unclaimed wins, and the other is told
"Another collector took this one first" rather than finding out at the site.

**The drive.** Once accepted, the app draws the road route from the
collector's position to the site, with distance and a rough time. Qatra is not
a turn-by-turn navigator and does not pretend to be — "Open in maps" hands
over to the phone's own navigation.

Routes come from OSRM (`OSRM_URL`). If it cannot be reached, the app falls
back to a straight line scaled by a detour factor and says on screen that the
figure is an estimate. Note that site coordinates are sent to whichever
routing server is configured; the default is the public demo server, which is
fine for development but forbids production use.

### Running the collector flow locally

The dev build shows the SMS code on screen, so no gateway is needed:

    docker compose up -d
    cd mobile && npx expo start

Sign in as a collector, allow location, and post a collection from a site
owner's account in another session — it will appear on the board by itself.
