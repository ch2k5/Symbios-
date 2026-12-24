# Qatra

Collection of used motor oil and oily water from workshops in Algeria: workshops say what they have, collectors are
sent where the oil is, the state sees everything. Built for the SYMBIOSE hackathon.

## Repository

| Folder | What it is |
| --- | --- |
| [`backend/`](backend/) | Django REST API: the only part that touches the database. Business rules, planning, forecasts |
| [`frontend/`](frontend/) | React + Vite: the web dashboard (`/w`, supervisors) and the phone app (`/m`, workshops and collectors) |
| [`ai/`](ai/) | The models: `forecasting/` (stock forecasts), `route_optimization/` (OR-Tools routes) and `service/` (FastAPI AI service) |
| [`docs/`](docs/) | Hackathon brief (`00`), specification (`01`–`12`) and [`architecture/`](docs/architecture/README.md) |
| [`design/`](design/) | Visual design references |

How the parts fit together: [docs/architecture/README.md](docs/architecture/README.md). What is left to build: [docs/architecture/gaps.md](docs/architecture/gaps.md).

## Run it

You need **Docker Desktop** for the one-command route, or **Python 3.12 or newer** and **Node 22 with pnpm** to run the
pieces directly. Every command below is run from the repository root unless it says otherwise.

### The whole stack, in one command

```powershell
docker compose up --build
```

Then open **http://localhost:8080**.

The first build takes a few minutes: the API image installs OR-Tools and scikit-learn. The stack is ready when the
log shows `Listening at: http://0.0.0.0:8000`. The database is migrated and filled with demo data on first start,
so there is nothing else to run.

If port 8080 is already taken, choose another one — nothing else needs changing:

```powershell
$env:WEB_PORT="8090"; docker compose up --build    # then http://localhost:8090
```

Stop it with `Ctrl+C`, or `docker compose down` from another terminal. `docker compose down -v` also deletes the
database, so the next start seeds fresh demo data.

### Without Docker: two terminals

Terminal 1 — the backend, from `backend/`. The first run creates the virtual environment and the demo data; after
that only the last line is needed.

```powershell
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt
.venv\Scripts\python manage.py migrate
.venv\Scripts\python manage.py seed_demo --yes   # demo data: real OpenStreetMap workshops, simulated volumes
.venv\Scripts\python manage.py runserver         # http://127.0.0.1:8000
```

Terminal 2 — the interface, from `frontend/`:

```powershell
pnpm install
pnpm dev        # http://localhost:5173, forwards /api to the backend on :8000
```

Both ports are fixed: if 5173 or 8000 is already in use the server stops instead of moving to another port. Free
the port, or run the Docker stack instead.

Check the backend is up on its own, without the interface:

```powershell
curl http://127.0.0.1:8000/api/config
```

### Optional: the AI as a separate service

The Docker stack already runs it. To reproduce that split without Docker, from the repository root:

```powershell
backend\.venv\Scripts\pip install -r ai\requirements.txt
backend\.venv\Scripts\python -m uvicorn ai.service.app:app --port 8100
```

Then start the backend pointing at it, from `backend/`:

```powershell
$env:AI_SERVICE_URL="http://127.0.0.1:8100"; .venv\Scripts\python manage.py runserver
```

Without it the backend runs the same models in-process, so nothing else changes.

### Where the interfaces are

Both interfaces are one React app, told apart by the path. Use `http://localhost:8080` for the Docker stack or
`http://localhost:5173` for `pnpm dev`, and add:

| Path | What opens | Who signs in there |
| --- | --- | --- |
| `/` | Start page: in demo mode, a list of roles to enter with one click | anyone |
| `/m` | **Phone app** — declare a stock, accept a collection, scan the hand-over QR | site owners, collectors |
| `/w` | **Dashboard** — map, live board, account review, forecasts | supervisors, decision makers, administrators |
| `/sign-in` | Dashboard sign-in, by e-mail and password | government roles |
| `/m/sign-in` | Phone sign-in, by Algerian phone number and a code | site owners, collectors |
| `/api/config` | Plain JSON; use it to check the backend answers | — |

The quickest way in is `/`: in demo mode it lists every role, and signing in needs no password. The phone app is
built for a narrow screen — open it in your browser's device toolbar, or on a real phone as below.

### Opening it on a real phone

The backend only answers to host names it has been told about, so name the address you will type on the phone.
For the Docker stack, with your computer's address on the wifi:

```powershell
$env:WEB_PORT="8090"; $env:DJANGO_ALLOWED_HOSTS="localhost,127.0.0.1,backend,192.168.1.10"; docker compose up --build
```

Then open `http://192.168.1.10:8090/m` on the phone, on the same wifi. Replace the address with your own
(`ipconfig` shows it). Over the internet instead, run a tunnel such as `ngrok http 8090` and add the tunnel's
domain to the same variable — the tunnel's HTTPS address is then what the phone opens.

## Checks

```powershell
cd backend;  .venv\Scripts\python manage.py test core      # API, rules, planning, handover, collector sign-up, AI service
cd frontend; pnpm exec tsc -b; pnpm run lint; pnpm run check:arabic
```

Map data © OpenStreetMap contributors (ODbL).
