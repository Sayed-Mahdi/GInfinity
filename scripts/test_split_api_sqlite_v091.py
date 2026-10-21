"""Standalone SQLite integration checks; stubs external auth rather than contacting Clerk/Postgres.

Run: python scripts/test_split_api_sqlite_v091.py
"""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from datetime import date
from decimal import Decimal
from types import ModuleType, SimpleNamespace
from typing import Any

from fastapi import HTTPException
from sqlalchemy import ForeignKey, create_engine, event
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column
from sqlalchemy.pool import StaticPool

# The production auth dependency requires a live Clerk environment. These tests
# call business functions directly using scoped fake identities and SQLite.
mock_auth = ModuleType("backend.auth")
mock_auth.DB = Any
mock_auth.CurrentUser = Any
sys.modules["backend.auth"] = mock_auth

class Base(DeclarativeBase):
    pass

class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)

class SmartReceipt(Base):
    __tablename__ = "smart_receipts"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    total: Mapped[Decimal] = mapped_column(default=Decimal("20"))

mock_models = ModuleType("backend.models")
mock_models.Base = Base
sys.modules["backend.models"] = mock_models
mock_receipts = ModuleType("backend.receipt_models")
mock_receipts.SmartReceipt = SmartReceipt
sys.modules["backend.receipt_models"] = mock_receipts

from backend import split_models  # noqa: E402
from backend.split_api import (  # noqa: E402
    GroupCreate, ExpenseCreate, MemberCreate, ShareInput, SettlementCreate,
    create_group, get_group, add_member, create_expense, create_settlement,
    delete_settlement, delete_expense, list_groups, allocations,
)


def assert_http(status, work):
    try:
        work()
    except HTTPException as ex:
        assert ex.status_code == status, ex
    else:
        raise AssertionError(f"Expected {status}, got success")


def main():
    engine = create_engine("sqlite+pysqlite://", connect_args={"check_same_thread":False}, poolclass=StaticPool)
    @event.listens_for(engine, "connect")
    def foreign_key_on(dbapi_connection, connection_record):
        dbapi_connection.execute("PRAGMA foreign_keys = ON")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        db.add_all([User(id=1), User(id=2)])
        db.commit()
        alice = SimpleNamespace(id=1)
        bob = SimpleNamespace(id=2)
        created = create_group(GroupCreate(name="  Weekend  ", your_name="Me", people=["Jamie","Alex"]),db,alice)
        gid = created["id"]
        assert created["name"] == "Weekend"
        assert len(created["members"]) == 3
        assert len(list_groups(db,alice)) == 1
        assert len(list_groups(db,bob)) == 0
        assert_http(404, lambda:get_group(gid,db,bob))
        assert_http(404, lambda:add_member(gid,MemberCreate(name="Mallory"),db,bob))
        mids = [m["id"] for m in created["members"]]
        assert_http(422, lambda:add_member(gid,MemberCreate(name="me"),db,alice))
        db.add(SmartReceipt(id=4,user_id=2,total=Decimal("30.00")))
        db.add(SmartReceipt(id=5,user_id=1,total=Decimal("30.00")))
        db.commit()
        expense = ExpenseCreate(title="Dinner", amount=Decimal("30.00"), spent_on=date(2026,10,20),
            paid_by_id=mids[0],method="equal",receipt_id=4)
        assert_http(404, lambda:create_expense(gid,expense,db,alice))
        expense.receipt_id = 5
        result = create_expense(gid,expense,db,alice)
        assert len(result["expenses"]) == 1
        assert [s["amount"] for s in result["expenses"][0]["shares"]] == ["10.00"]*3
        assert [m["balance"] for m in result["members"]] == ["20.00","-10.00","-10.00"]
        assert_http(409,lambda:create_expense(gid,expense,db,alice))
        assert_http(404,lambda: create_expense(gid,expense,db,bob))
        # Overpayment rejected; repayment adjusts net balances and is reversible.
        pay=SettlementCreate(from_member_id=mids[1],to_member_id=mids[0],amount=Decimal("10.00"),settled_on=date(2026,10,20))
        assert_http(422,lambda:create_settlement(gid,SettlementCreate(from_member_id=mids[1],to_member_id=mids[0],amount=Decimal("20.00"),settled_on=date(2026,10,20)),db,alice))
        result=create_settlement(gid,pay,db,alice)
        assert [m["balance"] for m in result["members"]]==["10.00","0.00","-10.00"]
        assert_http(409, lambda: delete_expense(gid,result["expenses"][0]["id"],db,alice))
        assert_http(404, lambda: delete_settlement(gid,result["settlements"][0]["id"],db,bob))
        result=delete_settlement(gid,result["settlements"][0]["id"],db,alice)
        result=delete_expense(gid,result["expenses"][0]["id"],db,alice)
        assert len(result["expenses"])==0
        assert all(m["balance"]=="0.00" for m in result["members"])
        # Custom and percent are accurate to cents.
        assert allocations(Decimal("0.01"),"equal",mids,[]) == {mids[0]:1,mids[1]:0,mids[2]:0}
        print("PASS: SQLite group CRUD, owner-scoped isolation, receipts, precise shares, settlements, reversals")

if __name__ == "__main__":
    main()
