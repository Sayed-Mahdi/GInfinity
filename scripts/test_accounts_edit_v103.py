"""StalkMoney Accounts v0.10.3 offline integration tests; isolated SQLite, no live database."""
from datetime import date
from decimal import Decimal
from pathlib import Path
from types import ModuleType, SimpleNamespace
from typing import Any
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from fastapi import HTTPException
from sqlalchemy import ForeignKey, create_engine, event, select
from sqlalchemy.orm import Mapped, Session, mapped_column
from sqlalchemy.pool import StaticPool
from backend.models import Base, Transaction

fake_auth = ModuleType("backend.auth")
fake_auth.DB = Any
fake_auth.CurrentUser = Any
sys.modules["backend.auth"] = fake_auth

class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)

from backend.account_models import Account, AccountTransfer
from backend.accounts_api import (
    AccountCreate, AccountUpdate, TransferCreate,
    account_has_activity, create_account, get_account, list_accounts,
    create_transfer, update_account,
)


def expect_status(code, fn):
    try: fn()
    except HTTPException as e: assert e.status_code == code, (e.status_code, e.detail)
    else: raise AssertionError(f"Expected HTTP {code}")


def main():
    engine = create_engine('sqlite+pysqlite://', connect_args={'check_same_thread':False}, poolclass=StaticPool)
    @event.listens_for(engine, 'connect')
    def enforce_foreign_keys(conn, record): conn.execute('PRAGMA foreign_keys=ON')
    Base.metadata.create_all(engine)
    alice, bob = SimpleNamespace(id=1), SimpleNamespace(id=2)
    with Session(engine) as db:
        db.add_all([User(id=1),User(id=2)]); db.commit()
        checking = create_account(AccountCreate(name='Checking', account_type='checking', opening_balance='100.00'), db, alice)
        aid = checking['id']
        assert checking['has_activity'] is False
        # An unused account can correct its baseline.
        updated = update_account(aid, AccountUpdate(name=' Everyday checking ', account_type='savings', opening_balance='125.00'), db, alice)
        assert updated['name']=='Everyday checking' and updated['account_type']=='savings'
        assert updated['opening_balance']==Decimal('125.00') and updated['balance']=='125.00'
        assert updated['has_activity'] is False
        expect_status(404, lambda: update_account(aid, AccountUpdate(name='Hacked'), db, bob))
        expect_status(404, lambda: get_account(aid, db, bob))
        assert list_accounts(db, bob) == []
        # Any linked transaction locks opening balance, but name/type can still change.
        tx = Transaction(user_id=alice.id,account_id=aid,kind='expense',amount='20.00',category='Dining',description=None,transaction_date=date(2026,10,20))
        db.add(tx);db.commit()
        assert get_account(aid,db,alice)['has_activity'] is True
        expect_status(409, lambda: update_account(aid, AccountUpdate(opening_balance='400.00'),db,alice))
        good = update_account(aid, AccountUpdate(name='New name',account_type='checking'),db,alice)
        assert good['balance']=='105.00' and good['opening_balance']==Decimal('125.00')
        assert db.scalar(select(Transaction.amount).where(Transaction.id==tx.id))==Decimal('20.00')
        other = create_account(AccountCreate(name='Savings',account_type='savings',opening_balance='50.00'),db,alice)
        assert other['has_activity'] is False
        # Transfer-created activity also locks baseline, including recipient accounts.
        transfer = create_transfer(TransferCreate(source_account_id=aid,destination_account_id=other['id'],amount='5.00',transfer_date=date(2026,10,20)),db,alice)
        assert transfer.amount==Decimal('5.00')
        assert account_has_activity(db,db.get(Account,other['id']))
        expect_status(409, lambda:update_account(other['id'],AccountUpdate(opening_balance='70'),db,alice))
        assert get_account(aid,db,alice)['balance']=='100.00'
        assert get_account(other['id'],db,alice)['balance']=='55.00'
        assert db.scalar(select(AccountTransfer.amount))==Decimal('5.00')
        assert len(list_accounts(db,alice))==2
        assert len(list_accounts(db,bob))==0
        for bad in ({}, {'name':'   '},{'name':None},{'opening_balance':None},{'account_type': 'credit'}):
            try:AccountUpdate(**bad)
            except Exception:pass
            else:raise AssertionError('Invalid edit was accepted: '+repr(bad))
    page = (Path(__file__).resolve().parents[1] / 'web/app/accounts/page.tsx').read_text()
    css = (Path(__file__).resolve().parents[1] / 'web/app/accounts/accounts.module.css').read_text()
    api = (Path(__file__).resolve().parents[1] / 'web/lib/api.ts').read_text()
    assert 'PageTitle' not in page and 'MONEY / ACCOUNTS' not in page
    assert 'Every balance, one simple view.' not in page
    assert 'openEditAccount' in page and 'editButton' in css and 'updateAccount:' in api
    assert 'editingAccount?.has_activity' in page
    print('PASS: owner-only account edits, unused opening balance corrections, active balance protection, transactions/transfers unchanged, compact UI, edit controls')

if __name__=='__main__':main()
