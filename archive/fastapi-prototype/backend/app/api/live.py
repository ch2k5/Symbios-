"""The live board of open commissions.

A collector keeps this open while waiting for work, the way a driver app does.
Each connection carries its own filters; when anything in the pool changes,
the connection re-reads its own view and sends a whole snapshot.

Sending a snapshot rather than a diff is deliberate. The list is small and
short-lived, and a client that misses or mis-applies one patch would sit
staring at a job that is no longer there — the one failure that matters here.
"""

import asyncio
import logging

from fastapi import APIRouter, WebSocket, WebSocketDisconnect, status
from sqlalchemy.orm import Session

from .. import accounts, events, security
from ..db import ReadSessionLocal
from ..models import Role
from .collector import list_open

log = logging.getLogger("qatra.live")

router = APIRouter(tags=["live"])

#: Re-reading on every event would hammer the database if several commissions
#: were created at once; this collects a burst into one refresh.
DEBOUNCE_S = 0.3

#: Without traffic a silent socket can be dropped by a proxy or a dozing
#: phone; a ping is cheaper than a reconnect.
PING_S = 25.0

DEFAULTS = {"radius_km": 25.0, "min_volume": None, "max_volume": None}


class Filters:
    """What one collector is watching for."""

    def __init__(self) -> None:
        self.lat: float | None = None
        self.lng: float | None = None
        self.radius_km: float = DEFAULTS["radius_km"]
        self.min_volume: float | None = None
        self.max_volume: float | None = None

    @property
    def ready(self) -> bool:
        return self.lat is not None and self.lng is not None

    def update(self, message: dict) -> None:
        """Apply a client message, ignoring anything it has no business setting."""
        if (lat := message.get("lat")) is not None and -90 <= float(lat) <= 90:
            self.lat = float(lat)
        if (lng := message.get("lng")) is not None and -180 <= float(lng) <= 180:
            self.lng = float(lng)
        if (radius := message.get("radius_km")) is not None:
            self.radius_km = min(max(float(radius), 0.1), 500.0)
        for name in ("min_volume", "max_volume"):
            if name in message:
                value = message[name]
                setattr(self, name, None if value is None else max(float(value), 0.0))


def snapshot(filters: Filters) -> list[dict]:
    """Read this connection's view. Runs in a worker thread: the session is sync."""
    with ReadSessionLocal() as db:
        rows = list_open(
            db,
            filters.lat,
            filters.lng,
            filters.radius_km,
            filters.min_volume,
            filters.max_volume,
        )
    return [r.model_dump(mode="json") for r in rows]


def authenticate(token: str) -> accounts.Account | None:
    """Resolve the bearer token a WebSocket carries in its query string.

    A browser cannot set headers on a WebSocket handshake, so the token comes
    as a query parameter. It is the same signed token the REST calls use and
    is checked the same way.
    """
    try:
        claims = security.decode_access_token(token)
    except security.InvalidToken:
        return None

    role = Role(claims["role"])
    if role is not Role.collector:
        return None

    with ReadSessionLocal() as db:
        account = accounts.get_by_id(db, role, claims["sub"])
        if account is None or not account.is_active:
            return None
        # Detached from the session on purpose: only the id is used after this.
        db.expunge(account)
        return account


@router.websocket("/ws/collector/available")
async def available_feed(websocket: WebSocket, token: str = "") -> None:
    account = await asyncio.to_thread(authenticate, token)
    if account is None:
        # Closed before accept: no handshake, nothing leaked about why.
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    await websocket.accept()

    filters = Filters()
    queue = events.hub.subscribe()
    log.info("collector %s watching the board", str(account.id)[:8])

    async def send_snapshot() -> None:
        if not filters.ready:
            return
        items = await asyncio.to_thread(snapshot, filters)
        await websocket.send_json({"type": "snapshot", "items": items})

    async def read_client() -> None:
        """Filters arrive as plain JSON and may change at any time."""
        while True:
            message = await websocket.receive_json()
            filters.update(message)
            await send_snapshot()

    async def push_changes() -> None:
        while True:
            try:
                await asyncio.wait_for(queue.get(), timeout=PING_S)
            except TimeoutError:
                await websocket.send_json({"type": "ping"})
                continue
            # Collect a burst of changes into one refresh.
            await asyncio.sleep(DEBOUNCE_S)
            while not queue.empty():
                queue.get_nowait()
            await send_snapshot()

    reader = asyncio.create_task(read_client())
    pusher = asyncio.create_task(push_changes())
    try:
        done, pending = await asyncio.wait(
            {reader, pusher}, return_when=asyncio.FIRST_COMPLETED
        )
        for task in pending:
            task.cancel()
        for task in done:
            task.result()  # surface a real error rather than swallow it
    except WebSocketDisconnect:
        pass
    except Exception:  # noqa: BLE001
        log.exception("live board failed for collector %s", str(account.id)[:8])
    finally:
        events.hub.unsubscribe(queue)
        for task in (reader, pusher):
            task.cancel()
