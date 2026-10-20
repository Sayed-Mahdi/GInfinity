
from datetime import date, datetime
from decimal import Decimal
from pathlib import Path
from typing import Annotated, Literal

from fastapi import Depends, FastAPI, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from backend.database import engine
from backend.models import Transaction
from backend.accounts_api import router as accounts_router, validate_account


# ==========================================
# GINFINITY FINANCIAL API
# ==========================================

app = FastAPI(
    title="GInfinity Financial API",
    description="Financial intelligence backend powered by PostgreSQL",
    version="0.1.0",
)


# ==========================================
# DATABASE CONNECTION
# ==========================================

def get_db():
    with Session(engine) as session:
        yield session


DB = Annotated[Session, Depends(get_db)]


# ==========================================
# TRANSACTION SCHEMAS
# ==========================================

class TransactionCreate(BaseModel):
    kind: Literal["income", "expense"]

    amount: Decimal = Field(
        gt=0,
        max_digits=18,
        decimal_places=2,
    )

    category: str = Field(
        min_length=1,
        max_length=100,
    )

    description: str | None = Field(
        default=None,
        max_length=500,
    )

    transaction_date: date
    account_id: int | None = Field(default=None, gt=0)


class TransactionResponse(TransactionCreate):
    model_config = ConfigDict(from_attributes=True)

    id: int
    created_at: datetime


# ==========================================
# HOME
# ==========================================

@app.get("/")
def home():
    return {
        "application": "GInfinity",
        "status": "running",
        "database": "PostgreSQL",
    }


# ==========================================
# CREATE TRANSACTION
# ==========================================

@app.post(
    "/api/transactions",
    response_model=TransactionResponse,
    status_code=201,
)
def create_transaction(
    data: TransactionCreate,
    db: DB,
):
    validate_account(db, data.account_id)
    transaction = Transaction(**data.model_dump())

    db.add(transaction)
    db.commit()
    db.refresh(transaction)

    return transaction


# ==========================================
# GET ALL TRANSACTIONS
# ==========================================

@app.get(
    "/api/transactions",
    response_model=list[TransactionResponse],
)
def list_transactions(
    db: DB,
    month: str | None = None,
):
    query = select(Transaction)

    if month:
        try:
            start_date = date.fromisoformat(month + "-01")

            if start_date.strftime("%Y-%m") != month:
                raise ValueError("Invalid month")

            if start_date.month == 12:
                end_date = date(start_date.year + 1, 1, 1)
            else:
                end_date = date(
                    start_date.year,
                    start_date.month + 1,
                    1,
                )

        except ValueError:
            raise HTTPException(
                status_code=422,
                detail="Month must be in YYYY-MM format",
            )

        query = query.where(
            Transaction.transaction_date >= start_date,
            Transaction.transaction_date < end_date,
        )

    return db.scalars(
        query.order_by(Transaction.id.desc()).limit(100)
    ).all()

    return transactions


# ==========================================
# GET SINGLE TRANSACTION
# ==========================================

@app.get(
    "/api/transactions/{transaction_id}",
    response_model=TransactionResponse,
)
def get_transaction(
    transaction_id: int,
    db: DB,
):
    transaction = db.get(
        Transaction,
        transaction_id,
    )

    if transaction is None:
        raise HTTPException(
            status_code=404,
            detail="Transaction not found",
        )

    return transaction


# ==========================================
# UPDATE TRANSACTION
# ==========================================

@app.put(
    "/api/transactions/{transaction_id}",
    response_model=TransactionResponse,
)
def update_transaction(
    transaction_id: int,
    data: TransactionCreate,
    db: DB,
):
    transaction = db.get(
        Transaction,
        transaction_id,
    )

    if transaction is None:
        raise HTTPException(
            status_code=404,
            detail="Transaction not found",
        )

    validate_account(db, data.account_id)
    for key, value in data.model_dump().items():
        setattr(transaction, key, value)

    db.commit()
    db.refresh(transaction)

    return transaction


# ==========================================
# DELETE TRANSACTION
# ==========================================

@app.delete("/api/transactions/{transaction_id}")
def delete_transaction(
    transaction_id: int,
    db: DB,
):
    transaction = db.get(
        Transaction,
        transaction_id,
    )

    if transaction is None:
        raise HTTPException(
            status_code=404,
            detail="Transaction not found",
        )

    db.delete(transaction)
    db.commit()

    return {
        "message": "Transaction deleted successfully",
        "id": transaction_id,
    }


# ==========================================
# FINANCIAL SUMMARY WITH MONTHLY FILTERING
# ==========================================

@app.get("/api/summary")
def financial_summary(
    db: DB,
    month: str | None = None,
):
    filters = []

    # Example: month=2026-10
    if month is not None:
        try:
            if (
                len(month) != 7
                or month[4] != "-"
                or not month[:4].isdigit()
                or not month[5:].isdigit()
            ):
                raise ValueError("Invalid month")

            year = int(month[:4])
            month_number = int(month[5:])

            start_date = date(
                year,
                month_number,
                1,
            )

            if month_number == 12:
                end_date = date(
                    year + 1,
                    1,
                    1,
                )
            else:
                end_date = date(
                    year,
                    month_number + 1,
                    1,
                )

        except ValueError:
            raise HTTPException(
                status_code=422,
                detail="Month must be in YYYY-MM format",
            )

        filters = [
            Transaction.transaction_date >= start_date,
            Transaction.transaction_date < end_date,
        ]

    # TOTAL INCOME

    income = db.scalar(
        select(
            func.coalesce(
                func.sum(Transaction.amount),
                0,
            )
        ).where(
            Transaction.kind == "income",
            *filters,
        )
    )

    # TOTAL EXPENSES

    expenses = db.scalar(
        select(
            func.coalesce(
                func.sum(Transaction.amount),
                0,
            )
        ).where(
            Transaction.kind == "expense",
            *filters,
        )
    )

    # NET CASH FLOW

    net_cash_flow = income - expenses

    return {
        "month": month or "all-time",
        "total_income": f"{income:.2f}",
        "total_expenses": f"{expenses:.2f}",
        "net_cash_flow": f"{net_cash_flow:.2f}",
    }


# ==========================================
# SERVE GINFINITY DASHBOARD
# ==========================================

@app.get(
    "/transactions-ui",
    include_in_schema=False,
)
def transactions_ui():
    page = (
        Path(__file__).resolve().parent.parent
        / "frontend"
        / "transactions.html"
    )

    return FileResponse(page)
@app.get("/api/analytics/categories")
def spending_by_category(
    db: DB,
    month: str | None = None,
):
    query = (
        select(
            Transaction.category,
            func.sum(Transaction.amount).label("total"),
        )
        .where(Transaction.kind == "expense")
    )

    if month:
        try:
            start = date.fromisoformat(month + "-01")

            if start.strftime("%Y-%m") != month:
                raise ValueError()

            if start.month == 12:
                end = date(start.year + 1, 1, 1)
            else:
                end = date(start.year, start.month + 1, 1)

        except ValueError:
            raise HTTPException(
                status_code=422,
                detail="Month must be in YYYY-MM format",
            )

        query = query.where(
            Transaction.transaction_date >= start,
            Transaction.transaction_date < end,
        )

    rows = db.execute(
        query.group_by(Transaction.category)
        .order_by(func.sum(Transaction.amount).desc())
    ).all()

    return {
        "month": month or "all-time",
        "categories": [
            {
                "category": category,
                "total": f"{total:.2f}",
            }
            for category, total in rows
        ],
    }
@app.get("/api/analytics/monthly")
def monthly_analytics(db: DB, year: int = 2026):
    if year < 1900 or year > 9998:
        raise HTTPException(
            status_code=422,
            detail="Invalid year"
        )

    rows = db.execute(
        select(
            func.extract(
                "month",
                Transaction.transaction_date
            ).label("month"),
            Transaction.kind,
            func.sum(Transaction.amount)
        )
        .where(
            Transaction.transaction_date >= date(year, 1, 1),
            Transaction.transaction_date < date(year + 1, 1, 1)
        )
        .group_by(
            func.extract("month", Transaction.transaction_date),
            Transaction.kind
        )
    ).all()

    months = {
        month: {"income": Decimal("0"), "expense": Decimal("0")}
        for month in range(1, 13)
    }

    for month, kind, total in rows:
        months[int(month)][kind] = total

    return {
        "year": year,
        "months": [
            {
                "month": f"{year}-{month:02d}",
                "income": f"{months[month]['income']:.2f}",
                "expenses": f"{months[month]['expense']:.2f}"
            }
            for month in range(1, 13)
        ]
    }

# v0.2 account and transfer routes
app.include_router(accounts_router)
