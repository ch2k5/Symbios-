from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db, get_read_db
from ..models import Item
from ..schemas import ItemCreate, ItemOut, TaskRef
from ..tasks import build_report

router = APIRouter(prefix="/items", tags=["items"])


@router.get("", response_model=list[ItemOut])
def list_items(
    limit: int = 100,
    offset: int = 0,
    db: Session = Depends(get_read_db),  # replica
) -> list[Item]:
    stmt = select(Item).order_by(Item.id.desc()).limit(min(limit, 500)).offset(offset)
    return list(db.scalars(stmt))


@router.get("/{item_id}", response_model=ItemOut)
def get_item(item_id: int, db: Session = Depends(get_read_db)) -> Item:
    item = db.get(Item, item_id)
    if item is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "item not found")
    return item


@router.post("", response_model=ItemOut, status_code=status.HTTP_201_CREATED)
def create_item(
    payload: ItemCreate,
    db: Session = Depends(get_db),  # primary
) -> Item:
    item = Item(name=payload.name, description=payload.description)
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@router.delete("/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_item(item_id: int, db: Session = Depends(get_db)) -> None:
    item = db.get(Item, item_id)
    if item is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "item not found")
    db.delete(item)
    db.commit()


@router.post("/{item_id}/report", response_model=TaskRef, status_code=status.HTTP_202_ACCEPTED)
def queue_report(item_id: int, db: Session = Depends(get_read_db)) -> TaskRef:
    if db.get(Item, item_id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "item not found")
    async_result = build_report.delay(item_id)
    return TaskRef(task_id=async_result.id)
