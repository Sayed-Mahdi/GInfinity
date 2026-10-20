"""Authenticated subscription estimates and explicit user review (v0.6)."""
from datetime import date, timedelta
from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from backend.auth import DB, CurrentUser
from backend.models import Transaction
from backend.subscription_engine import detect_subscriptions
from backend.subscription_models import SubscriptionDecision

router = APIRouter(prefix="/api/subscriptions", tags=["Subscriptions"])
MAX_TRANSACTIONS = 10000
DAYS_LOOKBACK = 760


def load_report(db: DB, user_id: int) -> dict:
    cutoff = date.today() - timedelta(days=DAYS_LOOKBACK)
    txs = db.scalars(select(Transaction).where(
        Transaction.user_id == user_id,
        Transaction.kind == "expense",
        Transaction.transaction_date >= cutoff,
        Transaction.transaction_date <= date.today(),
    ).order_by(Transaction.transaction_date.desc(), Transaction.id.desc()).limit(MAX_TRANSACTIONS)).all()
    decisions = {d.merchant_key: d.decision for d in db.scalars(
        select(SubscriptionDecision).where(SubscriptionDecision.user_id == user_id)
    ).all()}
    return detect_subscriptions(txs, decisions)


@router.get("")
def list_subscriptions(db: DB, user: CurrentUser):
    return load_report(db, user.id)


class ReviewChoice(BaseModel):
    action: Literal["confirm", "ignore", "reset"]


@router.put("/{merchant_key}")
def review_subscription(merchant_key: str, data: ReviewChoice, db: DB, user: CurrentUser):
    # Only keys generated from THIS user's own expenses may be reviewed.
    if len(merchant_key) != 40 or any(c not in "0123456789abcdef" for c in merchant_key):
        raise HTTPException(404, "Subscription candidate not found")
    report = load_report(db, user.id)
    if not any(item["key"] == merchant_key for item in report["items"]):
        raise HTTPException(404, "Subscription candidate not found")
    record = db.scalar(select(SubscriptionDecision).where(
        SubscriptionDecision.user_id == user.id,
        SubscriptionDecision.merchant_key == merchant_key,
    ))
    if data.action == "reset":
        if record:
            db.delete(record)
    else:
        result = "confirmed" if data.action == "confirm" else "ignored"
        if record:
            record.decision = result
        else:
            db.add(SubscriptionDecision(user_id=user.id, merchant_key=merchant_key, decision=result))
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(409, "Subscription review was changed concurrently; retry") from exc
    return {"saved": True, "action": data.action}
