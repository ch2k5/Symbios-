> **Archived.** This prototype is no longer the deliverable. The product is `backend/` + `frontend/` at the repository root; see `docs/architecture/README.md`.

# Qatra — working in `app/`

Qatra collects used cooking oil in Algeria. A **site owner** (restaurant,
canteen, workshop) says how many litres are waiting; a **collector** drives a
van, sees open collections near them, and takes one on.

`app/` is the product. The repository root also holds `frontend/` and
`backend/` — a separate implementation by a friend of the owner's, kept as a
design and architecture reference. **Never edit those; the deliverable is
`app/`.** `docs/01_*` … `docs/12_*` are the product specification, written by
the team, and are the source of truth for requirement ids like `FR-ACC-01`,
`US-G-01`, `M-04`, `G-02`, `C-01`.

## Layout

| Path | What it is |
| --- | --- |
| `app/backend` | FastAPI service, the only thing that touches the database |
| `app/mobile` | Expo / React Native app — both roles sign in here |
| `app/website` | React + Vite console where a supervisor reviews new accounts |
| `app/infra` | Postgres replication and RabbitMQ configuration |
| `app/docker-compose.yml` | The whole stack: 8 services |

Deeper documentation lives in [`docs/architecture/`](../docs/architecture/):
[system overview](../docs/architecture/README.md),
[backend](../docs/architecture/backend.md),
[data model](../docs/architecture/data-model.md),
[API reference](../docs/architecture/api.md),
[clients](../docs/architecture/clients.md).

## Commands

```powershell
cd app; docker compose up -d --build
```

```powershell
cd app/mobile; npx tsc --noEmit; npx expo lint
```

```powershell
cd app/website; npm run build; npm run lint
```

The backend runs from a **built image**, so a code change needs
`docker compose up -d --build backend` — plain `up -d` silently keeps the old
code. This has wasted time before.

Run the mobile checks before calling any mobile task done. There is no test
suite yet; verification means driving the running app, not reasoning about it.

## Things that are easy to get wrong

**Two Postgres instances, and the split is deliberate.** `get_db` is the
read-write primary; `get_read_db` is a physical hot standby that rejects writes
at the server. Collector and admin reads go to the replica. Site-owner reads go
to the **primary** on purpose: an owner who adds a site and immediately opens
the list must see it, and replication lag would show them an empty page.
Keep that split when adding routes, and say why in a comment if you depart
from it.

**The backend image must be rebuilt** — see above.

**Expo changes every SDK.** `app/mobile/AGENTS.md` is the binding guide for
that folder: check versioned docs rather than memory, and use
`npx expo install`, never `npm install`, for anything with native code. Note
that `AGENTS.md` prescribes Expo Router with routes in `src/app/`, while the
app actually uses React Navigation; this is a known, deliberate divergence,
not something to quietly "fix" in passing.

**`qr.read()` exists but nothing calls it.** The owner's half of the collection
code is built; the collector's scanner is not. Leave it until asked.

**The admin console is gated by a shared header token** (`X-Admin-Token`), not
by a login. Real supervisor sign-in (`A-10`) is not built. Do not present this
as finished authentication.

**Two things are open that should not be, once this is deployed:** `OSRM_URL`
defaults to the public OSRM demo server, which forbids production use and
receives site coordinates, and `/docs` is not gated on `DEBUG`. Neither
matters in development; both should be flagged before anything ships.

**The in-process event hub (`app/events.py`) only fans out inside one
process.** It is correct while a single uvicorn worker makes every change. A
second replica would need RabbitMQ fanout; `publish` is the seam.

## Conventions

**Comments say why, not what.** The codebase explains decisions — why the
replica, why snapshots instead of diffs, why the route is not drawn before a
collector accepts. Match that. Do not narrate what the next line obviously
does.

**Errors tell the person what to do.** "Another collector took this one first."
— not "409 Conflict". Server messages are written to be shown as-is.

**Colour never carries meaning alone.** A status is a word, and usually a shape
or icon too. A van cab in daylight is the worst place to tell one hue from
another.

**Yellow is paint, not page, and never text.** `#FFD600` marks the band behind
a title, the primary action, and fill levels. Everything else is ink on white
plates over a grey page. Two screens break this deliberately — the mobile
welcome screen is a full sheet of yellow, and the QR code sits on the only
black plate in the app. See the "The look" section of
[`app/mobile/README.md`](mobile/README.md); the tokens are in
`app/mobile/src/theme.ts`.

**British spelling** in prose and user-facing copy.

## Verifying

The stack must be up (`docker compose ps` from `app/`) before anything is
claimed to work. Useful test data already exists in the dev database; sign-in
codes are printed in the backend log and returned in the API response while
`DEBUG=true`.

Report what you actually saw. If a step could not be checked — a device you
cannot reach, a browser that blocked a request — say so plainly rather than
implying it passed.
