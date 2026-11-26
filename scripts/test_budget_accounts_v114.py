"""Offline v0.11.4 account-scope regression and authorization tests (in-memory SQLite)."""
import sys
from pathlib import Path
from decimal import Decimal
from datetime import date
from types import ModuleType, SimpleNamespace
from typing import Any
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
fake_auth=ModuleType('backend.auth')
fake_auth.DB=Any
fake_auth.CurrentUser=Any
sys.modules['backend.auth']=fake_auth
from fastapi import HTTPException
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Mapped, Session, mapped_column
from sqlalchemy.pool import StaticPool
from backend.models import Base, Transaction
from backend.account_models import Account
from backend.planning_api import (BudgetCreate, BudgetSettingsInput, create_budget, list_budgets,
                                  get_budget_settings, update_budget_settings)
import backend.planning_models

class User(Base):
    __tablename__='users'
    id:Mapped[int]=mapped_column(primary_key=True)

def run():
    eng=create_engine('sqlite+pysqlite://', connect_args={'check_same_thread':False}, poolclass=StaticPool)
    @event.listens_for(eng, 'connect')
    def enforce_fk(connection, _): connection.execute('PRAGMA foreign_keys=ON')
    Base.metadata.create_all(eng)
    alice=SimpleNamespace(id=1); bob=SimpleNamespace(id=2)
    with Session(eng) as db:
        db.add_all([User(id=1),User(id=2)]); db.flush()
        a1=Account(user_id=1,name='Checking',account_type='checking',currency='USD',opening_balance=Decimal('1000'))
        a2=Account(user_id=1,name='Savings',account_type='savings',currency='USD',opening_balance=Decimal('100'))
        b=Account(user_id=2,name='Private',account_type='cash',currency='USD',opening_balance=Decimal('0'))
        db.add_all([a1,a2,b]);db.flush()
        db.add_all([
            Transaction(user_id=1,account_id=a1.id,kind='expense',amount=Decimal('80'),category='Dining',transaction_date=date(2026,10,1)),
            Transaction(user_id=1,account_id=a2.id,kind='expense',amount=Decimal('40'),category='Dining',transaction_date=date(2026,10,2)),
            Transaction(user_id=1,account_id=None,kind='expense',amount=Decimal('30'),category='Dining',transaction_date=date(2026,10,3)),
            Transaction(user_id=2,account_id=b.id,kind='expense',amount=Decimal('999'),category='Dining',transaction_date=date(2026,10,4)),
            Transaction(user_id=1,account_id=a1.id,kind='income',amount=Decimal('10'),category='Dining',transaction_date=date(2026,10,5)),
        ]);db.commit()
        created=create_budget(BudgetCreate(month='2026-10',category='Dining',limit_amount='200'),db,alice)
        assert created['budgeted_spending']=='150.00',created
        assert get_budget_settings(db,alice)['selection_mode']=='all'
        selected=BudgetSettingsInput(selection_mode='selected',selected_account_ids=[a1.id],include_unassigned=False,warning_threshold=70)
        assert update_budget_settings(selected,db,alice)['selected_account_ids']==[a1.id]
        view=list_budgets(db,alice,'2026-10')
        assert view['budgeted_spending']=='80.00' and view['budgets'][0]['status']=='healthy',view
        assert not list_budgets(db,bob,'2026-10')['budgets']
        update_budget_settings(BudgetSettingsInput(selection_mode='selected',selected_account_ids=[],include_unassigned=True),db,alice)
        assert list_budgets(db,alice,'2026-10')['budgeted_spending']=='30.00'
        update_budget_settings(BudgetSettingsInput(selection_mode='selected',selected_account_ids=[],include_unassigned=False),db,alice)
        assert list_budgets(db,alice,'2026-10')['budgeted_spending']=='0.00'
        try:
            update_budget_settings(BudgetSettingsInput(selection_mode='selected',selected_account_ids=[b.id]),db,alice)
        except HTTPException as e: assert e.status_code==422
        else: raise AssertionError('Accepted another user\'s account')
        try:
            update_budget_settings(BudgetSettingsInput(selection_mode='selected',selected_account_ids=[a1.id,a1.id]),db,alice)
        except HTTPException as e: assert e.status_code==422
        else: raise AssertionError('Accepted duplicate account ID')
        update_budget_settings(BudgetSettingsInput(selection_mode='selected',selected_account_ids=[a1.id,a2.id],include_unassigned=False,warning_threshold=70),db,alice)
        assert list_budgets(db,alice,'2026-10')['budgets'][0]['status']=='healthy'
        update_budget_settings(BudgetSettingsInput(selection_mode='selected',selected_account_ids=[a1.id,a2.id],include_unassigned=False,warning_threshold=90),db,alice)
        assert list_budgets(db,alice,'2026-10')['budgets'][0]['status']=='healthy'
        update_budget_settings(BudgetSettingsInput(selection_mode='all',selected_account_ids=[],warning_threshold=70),db,alice)
        assert list_budgets(db,alice,'2026-10')['budgets'][0]['status']=='warning'
        assert db.query(Transaction).count()==5
    print('PASS: v0.11.4 legacy totals, account filtering, unassigned, thresholds, user isolation, invalid IDs, ledger preservation')

if __name__=='__main__':run()
