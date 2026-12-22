# Symbios — app stack

Four projects plus a containerised runtime:

| Path       | What it is                                                              |
| ---------- | ----------------------------------------------------------------------- |
| `website/` | React 19 + TypeScript (Vite), built to static files and served by nginx  |
| `mobile/`  | React Native 0.88 + TypeScript (Expo), iOS / Android / web               |
| `backend/` | FastAPI + SQLAlchemy 2, with Celery tasks                               |
| `infra/`   | Postgres primary-init and hot-standby entrypoint scripts                |

> **Note on "React Native for the website":** React Native targets mobile. The
> website is plain React (same component model, same TypeScript), built by Vite
> and served by nginx — which is what the nginx requirement implies. If you
> genuinely want one shared codebase across web and native, say so and the
> website can be swapped for `react-native-web` / Expo Web.

## Architecture

```
            browser                       phone / emulator
               │                                  │
         ┌─────▼──────┐                           │
         │  web       │  nginx :80                │
         │  (nginx)   │  static SPA + /api proxy  │
         └─────┬──────┘                           │
               │  /api/* ──► http://backend:8000  │
               └──────────────┬───────────────────┘
                              │
                     ┌────────▼────────┐
                     │  backend        │  FastAPI :8000
                     └──┬───────┬──────┘
          writes ───────┘       └─────── reads
               │                            │
   ┌───────────▼─────────┐     ┌────────────▼─────────┐
   │ postgres-primary    │────►│ postgres-replica     │
   │ read-write  :5432   │ WAL │ read-only   :5433    │
   └───────────┬─────────┘     └────────────┬─────────┘
               │                            │
               │   ┌────────────┐           │
               └───┤  rabbitmq  ├───────────┘
                   │   :5672    │
                   └─────┬──────┘
                         │
              ┌──────────┴──────────┐
              │ worker       beat   │  Celery
              └─────────────────────┘
```

Services in `docker-compose.yml`:

| Service            | Image                        | Host port       | Role                                      |
| ------------------ | ---------------------------- | --------------- | ----------------------------------------- |
| `web`              | `symbios-web:local` (nginx)  | `8080` → 80     | Serves the built SPA, proxies `/api`      |
| `backend`          | `symbios-backend:local`      | `8000`          | FastAPI (uvicorn)                         |
| `worker`           | same image                   | —               | `celery worker`                           |
| `beat`             | same image                   | —               | `celery beat` (periodic tasks)            |
| `flower`           | same image                   | `5555`          | Queue dashboard (profile `tools`)         |
| `rabbitmq`         | `rabbitmq:4-management`      | `5672`, `15672` | Broker + management UI                    |
| `postgres-primary` | `postgres:17`                | `5432`          | **Read-write** instance                   |
| `postgres-replica` | `postgres:17`                | `5433`          | **Read-only** streaming hot standby       |

### The two Postgres instances

They are a real primary/standby pair, not two independent databases:

- `postgres-primary` starts with `wal_level=replica` and a physical replication
  slot. `infra/postgres/primary/10-replication.sh` runs once on first boot to
  create the `replicator` role, the slot, and the `pg_hba.conf` entry.
- `postgres-replica` runs `infra/postgres/replica/entrypoint.sh`: on an empty
  data directory it clones the primary with `pg_basebackup -R`, then starts
  Postgres with `hot_standby=on`. It serves `SELECT`s and the **server itself**
  rejects any write (`cannot execute INSERT in a read-only transaction`) — the
  read-only guarantee does not depend on the application behaving.

The backend keeps two SQLAlchemy engines (`app/db.py`) and routes by intent:
`get_db` → primary for writes, `get_read_db` → replica for reads. Celery tasks
do the same (`app/tasks.py` reads from the replica, writes the report to the
primary).

Replication lag is real: an item created and immediately re-read may be a few
milliseconds behind. Read your own writes off the primary when that matters.

## Running the stack

```powershell
cd app
Copy-Item .env.example .env   # then change the passwords
docker compose up -d --build
```

Then:

- Web UI — http://localhost:8080 (set `WEB_PORT` in `.env` if 8080 is taken;
  the local `.env` in this repo is already on `8081`)
- API docs — http://localhost:8000/docs
- Health (both DBs + broker) — http://localhost:8000/health
- RabbitMQ management — http://localhost:15672
- Flower (optional) — `docker compose --profile tools up -d flower` → http://localhost:5555

Useful commands:

```powershell
docker compose logs -f backend worker
```

```powershell
docker compose down
```

```powershell
docker compose down -v
```

(`-v` also drops the Postgres volumes, so the replica re-clones on next start.)

### Checking replication

```powershell
docker compose exec postgres-primary psql -U symbios -d symbios -c "SELECT client_addr, state, sync_state FROM pg_stat_replication;"
```

```powershell
docker compose exec postgres-replica psql -U symbios -d symbios -c "INSERT INTO items (name) VALUES ('nope');"
```

The second command must fail with a read-only transaction error.

## API

| Method   | Path                  | Instance | Notes                                 |
| -------- | --------------------- | -------- | ------------------------------------- |
| `GET`    | `/health`             | both     | Probes primary, replica, broker       |
| `GET`    | `/items`              | replica  | `limit`, `offset`                     |
| `GET`    | `/items/{id}`         | replica  |                                       |
| `POST`   | `/items`              | primary  | `{ "name": ..., "description": ... }` |
| `DELETE` | `/items/{id}`         | primary  |                                       |
| `POST`   | `/items/{id}/report`  | replica  | Enqueues `build_report`, returns task |
| `GET`    | `/tasks/{task_id}`    | —        | Celery state + result                 |

Celery results are stored in Postgres (`db+postgresql+psycopg://…`), so there is
no Redis in the stack and task status survives a worker restart.

## Local development without Docker

**Backend**

```powershell
cd app/backend; python -m venv .venv; .venv\Scripts\Activate.ps1; pip install -r requirements.txt
```

```powershell
uvicorn app.main:app --reload
```

```powershell
celery -A app.celery_app.celery_app worker --loglevel=info
```

Copy `backend/.env.example` to `backend/.env` and point the URLs at
`localhost:5432` / `localhost:5433` (you can still run just the infrastructure
with `docker compose up -d postgres-primary postgres-replica rabbitmq`).

**Website**

```powershell
cd app/website; npm install; npm run dev
```

Vite proxies `/api` to `VITE_PROXY_TARGET` (default `http://localhost:8000`).

**Mobile**

```powershell
cd app/mobile; npm install; npm start
```

Set `EXPO_PUBLIC_API_URL` (see `mobile/.env.example`) — `http://10.0.2.2:8000`
for an Android emulator, `http://localhost:8000` for an iOS simulator, your LAN
IP for a physical device.

## Not included

- **Migrations.** Tables are created with `Base.metadata.create_all()` on
  backend startup. Add Alembic before anything ships.
- **Mobile is not containerised.** A React Native app builds to an `.ipa`/`.apk`
  via EAS or Xcode/Gradle; there is nothing meaningful to put in a container.
  Its only dependency on the stack is the API URL.
- **TLS, auth, rate limiting.** The nginx config terminates plain HTTP.
