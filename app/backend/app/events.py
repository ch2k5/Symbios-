"""In-process fan-out for live updates.

When a commission appears, is claimed, or is withdrawn, every collector
watching the list should see it without polling. The endpoints that change a
commission publish here; the WebSocket connections subscribe.

Scope, stated plainly: this is in-process. It carries changes made by *this*
backend process, which today is every change — the API is a single uvicorn
process and the Celery worker never writes commissions. Running more than one
worker or replica would need a shared bus instead, and RabbitMQ is already in
the stack for that. There is one obvious seam to replace: `publish`.
"""

import asyncio
import logging

log = logging.getLogger("qatra.events")

#: Something about the pool of open commissions changed. Subscribers re-read
#: their own filtered view rather than trusting a payload, so the event needs
#: to carry no detail and can never put a client out of step.
COMMISSIONS_CHANGED = "commissions_changed"


class Hub:
    def __init__(self) -> None:
        self._subscribers: set[asyncio.Queue[str]] = set()
        self._loop: asyncio.AbstractEventLoop | None = None

    def bind(self, loop: asyncio.AbstractEventLoop) -> None:
        """Remember the serving loop, so sync code can publish into it."""
        self._loop = loop

    def subscribe(self) -> asyncio.Queue[str]:
        queue: asyncio.Queue[str] = asyncio.Queue(maxsize=8)
        self._subscribers.add(queue)
        return queue

    def unsubscribe(self, queue: asyncio.Queue[str]) -> None:
        self._subscribers.discard(queue)

    def publish(self, event: str = COMMISSIONS_CHANGED) -> None:
        """Safe to call from a worker thread, which is where sync routes run."""
        loop = self._loop
        if loop is None or loop.is_closed():
            return
        try:
            loop.call_soon_threadsafe(self._fanout, event)
        except RuntimeError:  # loop shutting down
            pass

    def _fanout(self, event: str) -> None:
        for queue in list(self._subscribers):
            try:
                queue.put_nowait(event)
            except asyncio.QueueFull:
                # The client is already behind; it will re-read on the event
                # it does get, so dropping this one changes nothing.
                pass

    @property
    def listener_count(self) -> int:
        return len(self._subscribers)


hub = Hub()
