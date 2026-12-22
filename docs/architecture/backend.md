# The backend

FastAPI, in `app/backend/app/`. It is the only process that touches the
database; both clients go through it.

```
main.py        app wiring, CORS, lifespan, router registration
config.py      every setting, read from the environment
db.py          the two engines and their session factories
deps.py        auth guards: current_account, active_account, site_owner,
               collector_account, require_admin
models.py      SQLAlchemy tables
schemas.py     Pydantic request and response shapes
accounts.py    reading an account out of whichever table it lives in
security.py    JWT, OTP hashing, the clock
phone.py       Algerian number parsing and normalising
sms.py         where a one-time code goes
push.py        Expo push delivery
qr.py          ephemeral collection tickets
routing.py     road routing, with a straight-line fallback
events.py      the in-process fan-out hub
celery_app.py  Celery and its beat schedule
tasks.py       background jobs
api/           one module per router
```

## Two databases, on purpose

`db.py` builds two engines. `get_db` is the read-write primary;
`get_read_db` is a physical hot standby, so a write sent there fails at the
server rather than being caught by convention.

The split is not "reads go to the replica". It is:

| Caller | Database | Why |
| --- | --- | --- |
| Anything that writes | primary | Obvious |
| Collector board, accept, route, mine | replica for reads | A board is a few seconds stale either way |
| Admin request list, counts, detail | replica | A supervisor is reading, not racing |
| **Site owner** sites and collections | **primary**, including reads | An owner who adds a site and opens the list must see it; replication lag would show an empty page |

`database_replica_url` falls back to `database_url` when unset, so the API
still runs against a single Postgres.

## Accounts and sign-in

There is no password. A phone number gets a six-digit code by SMS, and the
code is exchanged for a bearer token (`FR-ACC-01`, `US-G-01`).

Site owners and collectors live in **two separate tables** — `siteowner` and
`collector` — because they carry different columns. `accounts.py` hides that:
given a role and an id it returns whichever row applies, and the JWT carries
both (`sub` and `role`), so a token identifies a row unambiguously.

Codes are stored in `phone_verification` as an HMAC hash, never in the clear.
The limits are in `config.py`: six digits, five minutes to live, sixty seconds
between sends, five attempts per code, five sends per number per hour
(`NFR-01`).

While `DEBUG=true` **and** `OTP_EXPOSE_IN_RESPONSE=true`, the code also comes
back in the API response so the flow can be walked through without a gateway.
Both must be true — `settings.expose_otp` is the `and` of them. There is no
real SMS gateway; `sms.py` logs the code (`console`) or drops it (`null`), and
is the single place to add one.

### The guards

Each builds on the one above it, in `deps.py`:

- `current_account` — a valid token, resolved to a row. Does **not** check
  `is_active`, so `/auth/me` works while an account is still under review.
- `active_account` — refuses an account that has not been accepted yet.
- `site_owner` / `collector_account` — the right role, active. Each returns
  403 with a sentence a person can read.
- `require_admin` — a shared `X-Admin-Token` header. A placeholder until
  supervisor sign-in (`A-10`) exists; an empty configured token closes the
  endpoints entirely.

### The account lifecycle

Sign-up creates the row with `is_active = false` and a row in `requests`. A
supervisor's decision flips `is_active` and stamps `requests.status`. The
phone is told by push, and the under-review screen also polls every 15 seconds,
because push cannot reach Expo Go, simulators, the web build, or a phone where
the permission was refused.

## Finding work

`api/collector.py` builds one query used by three endpoints. Distance filtering
uses `ST_DWithin`, which can use the spatial index; `ST_Distance` supplies the
column shown on each row but would scan if it did the filtering.

**Accepting is a single conditional `UPDATE`** that matches only while the
commission is still `onhold` and unclaimed, with `RETURNING` to see whether it
matched. No row means someone else won the race: the loser gets
409 *"Another collector took this one first."* — at the button, not at the
site. This is the one place where correctness depends on not reading first and
writing second.

### The live board

`api/live.py` serves `WS /ws/collector/available`. The token travels in the
query string because a browser cannot set headers on a WebSocket handshake; it
is checked **before** the socket is accepted, and a failure closes with
`WS_1008_POLICY_VIOLATION` saying nothing about why.

Each connection keeps its own filters and receives **whole snapshots, never
diffs**. The list is small, and a client that mis-applied a patch would show a
job that is already gone — the one failure that costs a collector a wasted
drive. Changes are debounced 0.3 s and coalesced; a ping every 25 s keeps the
connection from being reaped quietly.

`events.py` is the fan-out. A sync route runs in a worker thread, so `publish`
hops back to the serving loop with `loop.call_soon_threadsafe`. A full queue
drops the event rather than blocking, since the next snapshot supersedes it.
**This is in-process only.** It is correct while one uvicorn worker makes every
change; a second replica would need RabbitMQ fanout, and `publish` is the seam
to replace.

## The route to a site

`routing.py` asks OSRM for road geometry and converts GeoJSON `[lng, lat]` to
`[lat, lng]`. If the service cannot be reached it returns a straight line with
a ×1.3 detour factor, marked `source: "estimate"`, and the drive screen says so
on screen rather than passing a guess off as a road. It never raises — a
missing route must not stop a collector from setting off.

`OSRM_URL` defaults to the public demo server, which **forbids production use**
and receives site coordinates. Point it at your own instance, or set it empty
to always estimate.

## The collection code

`qr.py` issues `v1.<commission-id>.<expiry>.<nonce>.<signature>`, HMAC-SHA256
over everything before the signature. Deliberately not a JWT: a dense QR is
hard to scan in poor light, so the payload stays near 72 characters. Nothing
secret is inside — it names a commission, and the server decides what may be
done with it. Tickets live `QR_TTL_SECONDS` (120 by default) and the owner's
screen renews them on a countdown.

`qr.read()` verifies and returns the commission id. **Nothing calls it yet** —
the collector's scanner is not built.

## Background work

RabbitMQ carries Celery jobs; results land in Postgres
(`db+postgresql+psycopg`). `tasks.py` holds `notify_new_account`,
`notify_decision`, `count_pending_reviews` and a `heartbeat`, which `beat` runs
every five minutes. `flower` on 5555 shows what ran.

`push.py` posts to Expo's service. Backends are `expo` (really sends),
`console` (logs) and `null` (tests). Expo Go cannot receive push on recent
SDKs, so a development build is needed to watch one arrive.

## CORS

In debug, an origin regex accepts `localhost`, `127.0.0.1` and the private
ranges `10.x`, `192.168.x`, `172.16–31.x` on any port, so a phone on the same
Wi-Fi can reach the API by the computer's LAN address. Outside debug only the
explicit `CORS_ORIGINS` list applies. A rejected preflight shows up in the
backend log as `OPTIONS … 400`.

## Health

`GET /health` probes the primary, the replica and the broker, and reports each
separately, so a failure names the part that is down.
