from fastapi import APIRouter
from kombu import Connection
from sqlalchemy import text

from ..config import settings
from ..db import engine, read_engine
from ..schemas import Health

router = APIRouter(tags=["health"])


def _probe_engine(eng) -> str:
    try:
        with eng.connect() as conn:
            conn.execute(text("SELECT 1"))
        return "ok"
    except Exception as exc:  # noqa: BLE001 - surfaced as status text
        return f"error: {type(exc).__name__}"


def _probe_broker() -> str:
    try:
        with Connection(settings.celery_broker_url, connect_timeout=3) as conn:
            conn.connect()
        return "ok"
    except Exception as exc:  # noqa: BLE001
        return f"error: {type(exc).__name__}"


@router.get("/health", response_model=Health)
def health() -> Health:
    database = _probe_engine(engine)
    replica = _probe_engine(read_engine)
    broker = _probe_broker()
    ok = database == "ok" and replica == "ok" and broker == "ok"
    return Health(
        status="ok" if ok else "degraded",
        database=database,
        replica=replica,
        broker=broker,
    )
