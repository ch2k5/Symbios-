# Qatra — how the system is built

These documents describe what exists in `app/`. They are implementation notes:
the product specification lives in `docs/01_*` … `docs/12_*`, and where the two
disagree, the specification is the intent and this is the state.

| Document | Covers |
| --- | --- |
| [backend.md](backend.md) | The FastAPI service and its subsystems |
| [data-model.md](data-model.md) | Tables, states and what owns what |
| [api.md](api.md) | Every endpoint, with its guard and its database |
| [clients.md](clients.md) | The mobile app and the web console |
| [schema.dbml](schema.dbml) | The database schema in DBML |

Day-to-day instructions for working in the codebase are in
[`app/CLAUDE.md`](../../app/CLAUDE.md). Running the stack locally and walking
through the flows by hand is in [`app/README.md`](../../app/README.md).

## The shape of it

```
   site owner's phone          collector's phone         supervisor's browser
   (Expo / React Native)    (Expo / React Native)        (React + Vite, nginx)
            │                         │    ▲                       │
            │  REST + bearer token    │    │ WebSocket             │ REST
            │                         │    │ snapshots             │ X-Admin-Token
            └───────────┬─────────────┴────┼───────────────────────┘
                        ▼                  │
              ┌───────────────────────────────────────┐
              │        FastAPI  (app/backend)         │
              │  routers · auth · QR · routing · hub  │
              └───┬───────────────┬───────────────┬───┘
      writes      │               │ reads         │ jobs
                  ▼               ▼               ▼
        ┌──────────────┐   ┌──────────────┐   ┌──────────┐
        │  Postgres    │──▶│  Postgres    │   │ RabbitMQ │
        │  primary     │   │  replica     │   └────┬─────┘
        │  + PostGIS   │   │  (read-only) │        │
        └──────────────┘   └──────────────┘   ┌────▼─────┐
             streaming replication            │  Celery  │
                                              │ worker + │
                                              │   beat   │
                                              └────┬─────┘
                                                   │
                                            Expo push service
```

Eight containers, all defined in `app/docker-compose.yml`:

| Service | Default port | What it does |
| --- | --- | --- |
| `postgres-primary` | 5432 | Every write. PostGIS for site coordinates |
| `postgres-replica` | 5433 | Hot standby; refuses writes at the server |
| `rabbitmq` | 5672, 15672 | Celery broker, plus its management UI |
| `backend` | 8000 | The FastAPI service |
| `worker` | — | Celery worker: notifications |
| `beat` | — | Celery scheduler |
| `web` | 8082 | nginx serving the built console |
| `flower` | 5555 | Celery dashboard |

Ports come from `app/.env`; the table shows the defaults.

## The two journeys

**A site owner** signs up, waits for a supervisor to accept the account, adds a
site by dropping a pin on a map, and asks for a collection by naming a volume
in litres. While the request is still open they can show an ephemeral QR code
from its screen.

**A collector** signs up, waits for the same review, then watches a live board
of open collections near them, filtered by distance and volume. Accepting one
is a single conditional update — first to match wins — after which the app
draws the road route to the site and hands off to the phone's own maps for
turn-by-turn.

**A supervisor** opens the web console, filters incoming account requests, and
enables or disables an account. The decision reaches the phone as a push
notification.

## What is not built

- The collector's **QR scanner**. `app/backend/app/qr.py` can already read and
  verify a ticket; nothing calls it, so a collection is never marked finished
  by scanning.
- **Supervisor sign-in** (`A-10`). The console is gated by a shared
  `X-Admin-Token` header instead.
- **Arabic**, and the language switch (`M-02`). The apps are English-only, so
  Noto Sans Arabic is not loaded.
- **Help** (`M-07`).
- **Database migrations.** `init_db()` calls `create_all` at startup; a schema
  change today means recreating the volumes. Alembic is the intended
  replacement.
- Notifying a **site owner** when a collector accepts their request.
- Any **automated tests**. Verification is done by driving the running stack.
