# Qatra

Collection of used motor oil and oily water from workshops in Algeria: workshops say what they have, collectors are
sent where the oil is, the state sees everything. Built for the SYMBIOSE hackathon.

## Repository

| Folder | What it is |
| --- | --- |
| [`backend/`](backend/) | Django REST API: the only part that touches the database. Business rules, planning, forecasts |
| [`frontend/`](frontend/) | React + Vite: the web dashboard (`/w`, supervisors) and the phone app (`/m`, workshops and collectors) |
| [`ai/`](ai/) | The models: `forecasting/` (stock forecasts), `route_optimization/` (OR-Tools routes) and `service/` (FastAPI AI service) |
| [`docs/`](docs/) | Specification (`01`–`12`) and [`architecture/`](docs/architecture/README.md) |
| [`design/`](design/) | Visual design references |
| [`archive/`](archive/) | Earlier prototypes kept for reference; not run |

How the parts fit together: [docs/architecture/README.md](docs/architecture/README.md). What is left to build: [docs/architecture/gaps.md](docs/architecture/gaps.md).

## Run it locally (no Docker needed)

Backend (Python 3.12), from `backend/`:

```powershell
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt
.venv\Scripts\python manage.py migrate
.venv\Scripts\python manage.py seed_demo --yes   # demo data: real OpenStreetMap workshops, simulated volumes
.venv\Scripts\python manage.py runserver
```

Frontend (Node 22), from `frontend/`:

```powershell
pnpm install
pnpm dev        # http://localhost:5173, forwards /api to the backend on :8000
```

Open http://localhost:5173 and choose a demo role. In demo mode every sign-in code is shown on screen.

Optional, the AI as a separate service (FastAPI), from the repository root:

```powershell
backend\.venv\Scripts\pip install -r ai\requirements.txt
backend\.venv\Scripts\python -m uvicorn ai.service.app:app --port 8100
# then start the backend with:  $env:AI_SERVICE_URL="http://127.0.0.1:8100"; .venv\Scripts\python manage.py runserver
```

Without it the backend runs the same models in-process, so nothing else changes.

## Run the whole stack with Docker

```powershell
docker compose up --build    # http://localhost:8080
```

PostgreSQL, the API (gunicorn), the AI service (FastAPI, uvicorn) and the interface (nginx). The database is migrated and filled with demo data on first
start. Set `DJANGO_SECRET_KEY` and `POSTGRES_PASSWORD` before using it anywhere but your own computer.

## Checks

```powershell
cd backend;  .venv\Scripts\python manage.py test core      # API, rules, planning, handover, collector sign-up, AI service
cd frontend; pnpm exec tsc -b; pnpm run lint; pnpm run check:arabic
```

Map data © OpenStreetMap contributors (ODbL).
