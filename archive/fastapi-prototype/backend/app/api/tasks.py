from fastapi import APIRouter

from ..celery_app import celery_app
from ..schemas import TaskStatus

router = APIRouter(prefix="/tasks", tags=["tasks"])


@router.get("/{task_id}", response_model=TaskStatus)
def task_status(task_id: str) -> TaskStatus:
    result = celery_app.AsyncResult(task_id)
    payload: object | None = None
    if result.successful():
        payload = result.result
    elif result.failed():
        payload = {"error": str(result.result)}
    return TaskStatus(task_id=task_id, state=result.state, result=payload)
