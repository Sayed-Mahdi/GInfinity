"""Pure local tests, no external PostgreSQL connection required."""
from datetime import date
from decimal import Decimal

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from backend.models import Base, Transaction
from backend.account_models import Account, AccountTransfer
from backend.accounts_api import router, get_account_db, calculate_balance


@pytest.fixture
def test_app():
    engine = create_engine(
        "sqlite+pysqlite://", connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    app = FastAPI()
    app.include_router(router)

    def override():
        with Session(engine) as session:
            yield session

    app.dependency_overrides[get_account_db] = override
    yield TestClient(app), engine
    engine.dispose()


def test_accounts_and_transfer_are_not_expenses(test_app):
    client, engine = test_app
    account_a = client.post("/api/accounts", json={
        "name": "Checking", "account_type": "checking", "opening_balance": "1000.00"
    })
    account_b = client.post("/api/accounts", json={
        "name": "Savings", "account_type": "savings", "opening_balance": "500.00"
    })
    assert account_a.status_code == 201, account_a.text
    assert account_b.status_code == 201, account_b.text
    a, b = account_a.json()["id"], account_b.json()["id"]

    transfer = client.post("/api/transfers", json={
        "source_account_id": a, "destination_account_id": b, "amount": "200.00",
        "transfer_date": "2026-10-20"
    })
    assert transfer.status_code == 201, transfer.text

    with Session(engine) as db:
        db.add(Transaction(kind="expense", amount=Decimal("50.00"),
                           category="Groceries", transaction_date=date(2026, 10, 20), account_id=a))
        db.add(Transaction(kind="expense", amount=Decimal("70.00"),
                           category="Legacy", transaction_date=date(2026, 10, 20), account_id=None))
        db.commit()

    balances = {x["name"]: x["balance"] for x in client.get("/api/accounts").json()}
    assert balances == {"Checking": "750.00", "Savings": "700.00"}


def test_reject_invalid_transfer(test_app):
    client, _ = test_app
    a = client.post("/api/accounts", json={"name": "Cash", "account_type": "cash"}).json()["id"]
    assert client.post("/api/transfers", json={
        "source_account_id": a, "destination_account_id": a,
        "amount": "2.00", "transfer_date": "2026-10-20"
    }).status_code == 422
    assert client.post("/api/transfers", json={
        "source_account_id": a, "destination_account_id": 999,
        "amount": "2.00", "transfer_date": "2026-10-20"
    }).status_code == 422


def test_usd_only(test_app):
    client, _ = test_app
    assert client.post("/api/accounts", json={
        "name": "Euro", "account_type": "checking", "currency": "EUR"
    }).status_code == 422
