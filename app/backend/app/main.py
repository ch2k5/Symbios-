import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from .api import admin, auth, collector, commissions, health, live, locations, tasks
from .config import settings
from .db import init_db
from .events import hub

logging.basicConfig(level=logging.DEBUG if settings.debug else logging.INFO)
# The broker probe in /health opens an AMQP connection every few seconds; at
# DEBUG that drowns out everything else.
for noisy in ("amqp", "kombu", "urllib3"):
    logging.getLogger(noisy).setLevel(logging.WARNING)
log = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_: FastAPI):
    try:
        init_db()
    except Exception:  # noqa: BLE001 - keep the API up so /health can report
        log.exception("database initialisation failed")
    # Sync routes run in a worker thread; the hub needs this loop to reach
    # the WebSocket connections from there.
    hub.bind(asyncio.get_running_loop())

    if settings.jwt_secret == "dev-only-change-me":
        log.warning("JWT_SECRET is the development default. Set it before deploying.")
    yield


app = FastAPI(
    title=settings.app_name,
    version="0.1.0",
    lifespan=lifespan,
)

# In development, accept any localhost origin whatever the port. Metro, Vite
# and Expo Web all pick a free port at start-up, and a rejected pre-flight is
# reported to fetch() as a plain network error, which is a miserable thing to
# debug. Production uses the explicit list only.
# In development the app is opened from whatever address the machine happens
# to have: localhost on this computer, and the LAN address when the Metro link
# is opened on a phone. Metro also picks its port at random when 8081 is busy,
# so the port is left open too. Private ranges only — never a public origin —
# and only while debug is on. In a deployed environment CORS_ORIGINS is the
# only thing that counts.
_PRIVATE_HOST = (
    r"localhost"
    r"|127\.0\.0\.1"
    r"|10\.\d{1,3}\.\d{1,3}\.\d{1,3}"
    r"|192\.168\.\d{1,3}\.\d{1,3}"
    r"|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}"
)
dev_origin_regex = rf"http://(?:{_PRIVATE_HOST})(?::\d+)?" if settings.debug else None

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_origin_regex=dev_origin_regex,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(RequestValidationError)
async def validation_error(_, exc: RequestValidationError) -> JSONResponse:
    """Return field -> message, which is what the mobile forms render."""
    fields: dict[str, str] = {}
    for err in exc.errors():
        name = next(
            (str(p) for p in reversed(err["loc"]) if p not in ("body", "query")),
            "form",
        )
        msg = err.get("msg", "Invalid value").removeprefix("Value error, ")
        # Model-level validators cannot set a location, so they name their
        # field with a "field: message" prefix (see schemas.py).
        if name == "form" and ": " in msg:
            head, rest = msg.split(": ", 1)
            if head.isidentifier():
                name, msg = head, rest
        fields.setdefault(name, msg)
    return JSONResponse(
        status_code=422,
        content={"detail": "Check the highlighted fields.", "fields": fields},
    )


app.include_router(health.router)
app.include_router(auth.router)
app.include_router(admin.router)
app.include_router(locations.router)
app.include_router(commissions.router)
app.include_router(collector.router)
app.include_router(live.router)
app.include_router(tasks.router)


@app.get("/", tags=["health"])
def root() -> dict[str, str]:
    return {"service": settings.app_name, "docs": "/docs"}
