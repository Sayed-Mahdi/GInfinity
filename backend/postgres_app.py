"""StalkMoney local multiuser FastAPI application.

Prototype: localhost only. All financial endpoints require a valid session.
"""
from datetime import date, datetime
from decimal import Decimal
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, HTTPException, Query, Request
from backend.account_privacy import router as account_privacy_router
from backend.error_tracking import capture_errors
from backend.request_guards import RequestGuardMiddleware
from backend.settings import api_docs_enabled, check_production_ready
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import func, select

from backend.auth import DB, CurrentUser, router as auth_router
from backend.cancellation_partner_api import router as cancellation_partner_router
from backend.plaid_api import router as plaid_router
from backend.accounts_api import MAX_LIST, router as accounts_router, validate_account
from backend.account_lifecycle import router as account_lifecycle_router
from backend.imports_api import router as imports_router
from backend.manual_subscriptions_api import router as manual_subscriptions_router
from backend.subscriptions_api import router as subscriptions_router
from backend.g_ai import router as g_router
from backend.g_voice import router as voice_router
from backend.g_realtime_voice import router as realtime_voice_router
from backend.receipts_api import router as receipts_router
from backend.split_api import router as split_router
from backend.split_chat_api import router as split_chat_router
from backend.vault_api import router as vault_router
from backend.reimbursements_api import router as reimbursements_router
from backend.planning_api import router as planning_router
from backend.market_prices_api import router as market_prices_router
from backend.models import SPENDING_KINDS, Transaction, net_spending
from backend import account_models, user_models, import_models, subscription_models, receipt_models, split_models, vault_models, reimbursement_models, planning_models  # noqa: F401 - ORM metadata

from backend.control_center_api import router as control_center_router
from backend.control_ops_api import router as control_ops_router
from backend.control_request_metrics import observe_request

check_production_ready()  # GINFINITY_ENV=production refuses to start with unsafe settings (SEC-06)
_docs = api_docs_enabled()  # SEC-05: no public API docs in production
app = FastAPI(title="StalkMoney Financial API", version="0.10.0",
              docs_url="/docs" if _docs else None, redoc_url="/redoc" if _docs else None,
              openapi_url="/openapi.json" if _docs else None)


@app.get("/api/health", include_in_schema=False)
def health():
    """Liveness check for the host (Render): the app is up and the database answers."""
    from sqlalchemy import text
    from backend.database import engine
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
    except Exception:
        return JSONResponse(status_code=503, content={"status": "database unavailable"})
    return {"status": "ok"}


@app.middleware("http")
async def require_write_intent(request: Request, call_next):
    # Cross-site form submissions cannot set this custom header. Do not enable
    # wildcard credentialed CORS. Production still requires a full CSRF review.
    if request.url.path.startswith("/api/") and request.method in {"POST", "PUT", "PATCH", "DELETE"}:
        if request.headers.get("X-GInfinity-Intent") != "1":
            return JSONResponse(status_code=403, content={"detail": "Missing write-intent header"})
    return await call_next(request)


app.include_router(auth_router)
app.include_router(cancellation_partner_router)
app.include_router(accounts_router)
app.include_router(account_lifecycle_router)
app.include_router(imports_router)
app.include_router(subscriptions_router)
app.include_router(manual_subscriptions_router)
app.include_router(g_router)
app.include_router(voice_router)
app.include_router(realtime_voice_router)
app.include_router(receipts_router)
app.include_router(split_router)
app.include_router(split_chat_router)
app.include_router(vault_router)
app.include_router(reimbursements_router)
app.include_router(planning_router)
app.include_router(market_prices_router)
app.include_router(plaid_router)
app.include_router(control_center_router)
app.include_router(control_ops_router)
app.include_router(account_privacy_router)
app.middleware("http")(observe_request)
# Records unhandled errors (scrubbed) for the developer console and optional alerts (ADM-03).
app.middleware("http")(capture_errors)
# Outermost: per-IP rate limit and request-size cap before anything else runs (SEC-01, SEC-03).
app.add_middleware(RequestGuardMiddleware)


class TransactionCreate(BaseModel):
    kind: Literal["income", "expense"]
    amount: Decimal = Field(gt=0, max_digits=18, decimal_places=2)
    category: str = Field(min_length=1, max_length=100)
    description: str | None = Field(default=None, max_length=500)
    transaction_date: date
    account_id: int | None = Field(default=None, gt=0)


class TransactionResponse(TransactionCreate):
    model_config = ConfigDict(from_attributes=True)
    id: int
    created_at: datetime
    # refund only comes from linked banks; source says where the entry came from.
    kind: Literal["income", "expense", "refund"]
    source: str = "manual"
    plaid_transaction_id: int | None = None
    plaid_account_id: int | None = None


BANK_READ_ONLY = ("This transaction comes from your bank, so its amount and date can't be edited or deleted. "
                  "You can change its category or hide it instead.")


def month_range(month: str) -> tuple[date, date]:
    try:
        if len(month) != 7 or month[4] != "-" or not (month[:4] + month[5:]).isdigit():
            raise ValueError("Invalid format")
        start = date(int(month[:4]), int(month[5:]), 1)
        if start.year == 9999 and start.month == 12:
            raise ValueError("Date out of range")
        end = date(start.year + 1, 1, 1) if start.month == 12 else date(start.year, start.month + 1, 1)
        return start, end
    except ValueError:
        raise HTTPException(status_code=422, detail="Month must be YYYY-MM")


def period_filters(month: str | None):
    if not month:
        return []
    start, end = month_range(month)
    return [Transaction.transaction_date >= start, Transaction.transaction_date < end]


@app.get("/")
def home():
    return {"application": "StalkMoney", "status": "local prototype", "version": "0.10.0"}


@app.post("/api/transactions", response_model=TransactionResponse, status_code=201)
def create_transaction(data: TransactionCreate, db: DB, user: CurrentUser):
    validate_account(db, data.account_id, user.id)
    tx = Transaction(**data.model_dump(), user_id=user.id)
    db.add(tx)
    db.commit()
    db.refresh(tx)
    return tx


@app.get("/api/transactions", response_model=list[TransactionResponse])
def list_transactions(db: DB, user: CurrentUser, month: str | None = None,
                      limit: int = Query(default=100, ge=1, le=MAX_LIST)):
    return db.scalars(select(Transaction).where(Transaction.user_id == user.id, *period_filters(month))
                      .order_by(Transaction.transaction_date.desc(), Transaction.id.desc()).limit(limit)).all()


@app.get("/api/transactions/{transaction_id}", response_model=TransactionResponse)
def get_transaction(transaction_id: int, db: DB, user: CurrentUser):
    tx = db.scalar(select(Transaction).where(Transaction.id == transaction_id, Transaction.user_id == user.id))
    if tx is None:
        raise HTTPException(status_code=404, detail="Transaction not found")
    return tx


@app.put("/api/transactions/{transaction_id}", response_model=TransactionResponse)
def update_transaction(transaction_id: int, data: TransactionCreate, db: DB, user: CurrentUser):
    tx = db.scalar(select(Transaction).where(Transaction.id == transaction_id, Transaction.user_id == user.id))
    if tx is None:
        raise HTTPException(status_code=404, detail="Transaction not found")
    if tx.source == "bank":
        raise HTTPException(status_code=409, detail=BANK_READ_ONLY)
    validate_account(db, tx.account_id, user.id)
    validate_account(db, data.account_id, user.id)
    for key, value in data.model_dump().items():
        setattr(tx, key, value)
    db.commit()
    db.refresh(tx)
    return tx


@app.delete("/api/transactions/{transaction_id}")
def delete_transaction(transaction_id: int, db: DB, user: CurrentUser):
    tx = db.scalar(select(Transaction).where(Transaction.id == transaction_id, Transaction.user_id == user.id))
    if tx is None:
        raise HTTPException(status_code=404, detail="Transaction not found")
    if tx.source == "bank":
        raise HTTPException(status_code=409, detail=BANK_READ_ONLY)
    validate_account(db, tx.account_id, user.id)
    db.delete(tx)
    db.commit()
    return {"message": "Transaction deleted successfully", "id": transaction_id}


@app.get("/api/summary")
def financial_summary(db: DB, user: CurrentUser, month: str | None = None):
    predicates = [Transaction.user_id == user.id, *period_filters(month)]
    income = db.scalar(select(func.coalesce(func.sum(Transaction.amount), 0)).where(
        *predicates, Transaction.kind == "income"))
    # Spending is net of refunds (money back from a merchant is not income).
    expenses = db.scalar(select(func.coalesce(func.sum(net_spending()), 0)).where(
        *predicates, Transaction.kind.in_(SPENDING_KINDS)))
    return {"month": month or "all-time", "total_income": f"{income:.2f}",
            "total_expenses": f"{expenses:.2f}", "net_cash_flow": f"{income - expenses:.2f}"}


@app.get("/api/analytics/categories")
def spending_by_category(db: DB, user: CurrentUser, month: str | None = None):
    total = func.sum(net_spending())
    rows = db.execute(select(Transaction.category, total.label("total"))
                      .where(Transaction.user_id == user.id, Transaction.kind.in_(SPENDING_KINDS), *period_filters(month))
                      .group_by(Transaction.category).order_by(total.desc())).all()
    return {"month": month or "all-time", "categories": [
        {"category": cat, "total": f"{value:.2f}"} for cat, value in rows if value > 0  # fully refunded = no spending
    ]}


@app.get("/api/analytics/monthly")
def monthly_analytics(db: DB, user: CurrentUser, year: int = 2026):
    if year < 1900 or year > 9998:
        raise HTTPException(status_code=422, detail="Invalid year")
    month_expression = func.extract("month", Transaction.transaction_date)
    rows = db.execute(select(month_expression, Transaction.kind, func.sum(Transaction.amount))
                      .where(Transaction.user_id == user.id,
                             Transaction.transaction_date >= date(year, 1, 1),
                             Transaction.transaction_date < date(year + 1, 1, 1))
                      .group_by(month_expression, Transaction.kind)).all()
    months = {m: {"income": Decimal("0.00"), "expense": Decimal("0.00")} for m in range(1, 13)}
    for m, kind, value in rows:
        if kind == "refund":
            months[int(m)]["expense"] -= value
        else:
            months[int(m)][kind] = months[int(m)].get(kind, Decimal("0.00")) + value
    return {"year": year, "months": [
        {"month": f"{year}-{m:02d}", "income": f"{months[m]['income']:.2f}",
         "expenses": f"{months[m]['expense']:.2f}"} for m in range(1, 13)
    ]}


@app.get("/transactions-ui", include_in_schema=False)
def old_html_dashboard_disabled():
    # Legacy standalone HTML never had an authentication flow. Do not serve it.
    raise HTTPException(status_code=410, detail="This legacy page has been retired. Use the StalkMoney web app.")
