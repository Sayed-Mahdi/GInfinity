"""Authenticated CRUD of user-entered subscription schedules; ledger remains untouched."""
from datetime import date
from decimal import Decimal
from typing import Literal
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from backend.auth import DB, CurrentUser
from backend.manual_subscription_models import ManualSubscription

router = APIRouter(prefix="/api/manual-subscriptions", tags=["Manual Subscriptions"])

class ManualInput(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    amount: Decimal = Field(gt=0, le=10000000, max_digits=18, decimal_places=2)
    frequency: Literal["weekly", "monthly", "quarterly", "yearly"] = "monthly"
    next_due: date | None = None
    status: Literal["active", "paused", "cancelled"] = "active"
    notes: str | None = Field(default=None, max_length=500)

def output(item):
    return {"id": item.id,"name": item.name,"amount": str(item.amount),"frequency": item.frequency,"next_due": item.next_due.isoformat() if item.next_due else None,"status": item.status,"notes": item.notes,"source": "manual"}

@router.get("")
def list_manual(db: DB, user: CurrentUser):
    return [output(x) for x in db.scalars(select(ManualSubscription).where(ManualSubscription.user_id == user.id).order_by(ManualSubscription.id.desc())).all()]

@router.post("", status_code=201)
def create_manual(data: ManualInput, db: DB, user: CurrentUser):
    item = ManualSubscription(user_id=user.id, **data.model_dump())
    item.name = item.name.strip()
    if not item.name: raise HTTPException(422, "Name is required")
    db.add(item); db.commit(); db.refresh(item)
    return output(item)

def owned(db, user_id, id):
    item = db.scalar(select(ManualSubscription).where(ManualSubscription.id == id,ManualSubscription.user_id == user_id))
    if not item: raise HTTPException(404,"Subscription not found")
    return item

@router.put("/{id}")
def update_manual(id: int, data: ManualInput, db: DB, user: CurrentUser):
    item = owned(db, user.id, id)
    for key, value in data.model_dump().items(): setattr(item, key, value)
    item.name = item.name.strip()
    if not item.name: raise HTTPException(422,"Name is required")
    db.commit(); db.refresh(item)
    return output(item)

@router.delete("/{id}")
def delete_manual(id: int, db: DB, user: CurrentUser):
    db.delete(owned(db, user.id, id)); db.commit()
    return {"deleted": True}
