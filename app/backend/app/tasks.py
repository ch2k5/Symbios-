import time
from datetime import datetime, timezone

from sqlalchemy import func, select

from .celery_app import celery_app
from .db import ReadSessionLocal, SessionLocal
from .models import Item, Report


@celery_app.task(name="app.tasks.heartbeat")
def heartbeat() -> dict:
    """Trivial periodic task, useful to confirm beat + worker are alive."""
    return {"pong": datetime.now(timezone.utc).isoformat()}


@celery_app.task(name="app.tasks.build_report", bind=True)
def build_report(self, item_id: int) -> dict:
    """Read an item from the replica, do some 'work', write a report to the primary."""
    with ReadSessionLocal() as read_db:
        item = read_db.get(Item, item_id)
        if item is None:
            raise ValueError(f"item {item_id} not found")
        name, description = item.name, item.description

    # Stand-in for real work (aggregation, rendering, an upstream call...).
    time.sleep(3)
    body = f"Report for {name!r}: {description or 'no description'}"

    with SessionLocal() as db:
        report = Report(item_id=item_id, task_id=self.request.id, body=body)
        db.add(report)
        db.commit()
        db.refresh(report)
        report_id = report.id

    return {"report_id": report_id, "item_id": item_id, "body": body}


@celery_app.task(name="app.tasks.count_items")
def count_items() -> int:
    """Example of a read-only task hitting the replica."""
    with ReadSessionLocal() as read_db:
        return read_db.scalar(select(func.count()).select_from(Item)) or 0
