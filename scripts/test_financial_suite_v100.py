"""Offline integration tests; uses in-memory SQLite, never live StalkMoney data."""
import sys
from datetime import date
from decimal import Decimal
from pathlib import Path
from types import ModuleType, SimpleNamespace
from typing import Any
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))

fake=ModuleType('backend.auth');fake.CurrentUser=Any;fake.DB=Any
sys.modules['backend.auth']=fake
from fastapi import HTTPException
from sqlalchemy import ForeignKey, UniqueConstraint, create_engine, event
from sqlalchemy.orm import Mapped, Session, mapped_column
from sqlalchemy.pool import StaticPool
from backend.models import Base, Transaction
from backend.planning_api import (
  BudgetCreate,BudgetEdit,GoalInput,GoalMovement,AssetInput,TradeInput,MarkInput,
  create_budget,edit_budget,delete_budget,list_budgets,
  create_goal,edit_goal,record_goal_entry,list_goals,delete_goal,
  create_asset,create_trade,mark_asset,list_investments,delete_latest_trade,delete_asset
)

class User(Base):
    __tablename__='users'
    id:Mapped[int]=mapped_column(primary_key=True)
class Account(Base):
    __tablename__='accounts'
    id:Mapped[int]=mapped_column(primary_key=True)
    user_id:Mapped[int]=mapped_column(ForeignKey('users.id'))
    __table_args__=(UniqueConstraint('id','user_id'),)


def rejects(code,callback):
    try:callback()
    except HTTPException as e:assert e.status_code==code,(code,e.status_code,e.detail)
    else:raise AssertionError(f'Expected HTTP {code}')


def run():
    eng=create_engine('sqlite+pysqlite://',connect_args={'check_same_thread':False},poolclass=StaticPool)
    @event.listens_for(eng,'connect')
    def fk(connection,connection_record):connection.execute('PRAGMA foreign_keys=ON')
    Base.metadata.create_all(eng)
    alice=SimpleNamespace(id=1);bob=SimpleNamespace(id=2)
    with Session(eng) as db:
        db.add_all([User(id=1),User(id=2)]);db.flush()
        db.add_all([
            Transaction(user_id=1,kind='expense',amount=Decimal('25.00'),category='Groceries',transaction_date=date(2026,10,12)),
            Transaction(user_id=1,kind='expense',amount=Decimal('9.90'),category='groceries',transaction_date=date(2026,10,20)),
            Transaction(user_id=1,kind='expense',amount=Decimal('100.00'),category='Rent',transaction_date=date(2026,10,15)),
            Transaction(user_id=1,kind='expense',amount=Decimal('999.00'),category='Groceries',transaction_date=date(2026,9,12)),
            Transaction(user_id=2,kind='expense',amount=Decimal('800.00'),category='Groceries',transaction_date=date(2026,10,15))
        ]);db.commit()
        view=create_budget(BudgetCreate(month='2026-10',category=' Groceries ',limit_amount='40'),db,alice)
        assert view['budgets'][0]['spent']=='34.90' and view['budgets'][0]['status']=='warning'
        assert view['total_expenses']=='134.90' and view['unbudgeted_spending']=='100.00'
        rejects(409,lambda:create_budget(BudgetCreate(month='2026-10',category='gRoCeRiEs',limit_amount='50'),db,alice))
        assert list_budgets(db,bob,'2026-10')['budgets']==[]
        row_id=view['budgets'][0]['id']
        view=edit_budget(row_id,BudgetEdit(category='Groceries',limit_amount='30'),db,alice)
        assert view['budgets'][0]['status']=='over' and view['remaining']=='-4.90'
        rejects(404,lambda:delete_budget(row_id,db,bob))
        delete_budget(row_id,db,alice)
        assert not list_budgets(db,alice,'2026-10')['budgets']
        goal=create_goal(GoalInput(title='Emergency savings',target_amount='1000.00',target_date=date(2027,12,1)),db,alice)
        goal_id=goal['id']
        rejects(404,lambda:record_goal_entry(goal_id,GoalMovement(kind='deposit',amount='1',entry_date=date(2026,10,20)),db,bob))
        rejects(409,lambda:record_goal_entry(goal_id,GoalMovement(kind='withdrawal',amount='1',entry_date=date(2026,10,20)),db,alice))
        goal=record_goal_entry(goal_id,GoalMovement(kind='deposit',amount='400',entry_date=date(2026,10,20)),db,alice)
        assert goal['saved']=='400.00' and goal['progress']=='40'
        goal=record_goal_entry(goal_id,GoalMovement(kind='withdrawal',amount='50',entry_date=date(2026,10,20)),db,alice)
        assert goal['saved']=='350.00' and list_goals(db,bob)['goals']==[]
        goal=edit_goal(goal_id,GoalInput(title='Updated target',target_amount='300',target_date=None),db,alice)
        assert goal['achieved'] and goal['remaining']=='0.00'
        delete_goal(goal_id,db,alice)
        assert list_goals(db,alice)['goals']==[]
        data=create_asset(AssetInput(symbol='aapl',name='Apple',asset_type='stock'),db,alice)
        asset=data['assets'][0]['id']
        rejects(404,lambda:create_trade(asset,TradeInput(side='buy',quantity='1',unit_price='2',traded_on=date(2026,10,1)),db,bob))
        rejects(409,lambda:create_asset(AssetInput(symbol='AAPL',name='Duplicate'),db,alice))
        data=create_trade(asset,TradeInput(side='buy',quantity='2',unit_price='100',fee='2',traded_on=date(2026,10,1)),db,alice)
        data=create_trade(asset,TradeInput(side='buy',quantity='1',unit_price='160',traded_on=date(2026,10,5)),db,alice)
        rejects(409,lambda:create_trade(asset,TradeInput(side='sell',quantity='4',unit_price='200',traded_on=date(2026,10,6)),db,alice))
        assert len(list_investments(db,alice)['assets'][0]['trades'])==2, 'failed sale must roll back'
        data=create_trade(asset,TradeInput(side='sell',quantity='1',unit_price='200',fee='2',traded_on=date(2026,10,6)),db,alice)
        data=mark_asset(asset,MarkInput(price='180',marked_on=date(2026,10,20)),db,alice)
        holding=data['assets'][0]
        assert holding['quantity']=='2' and holding['cost_basis']=='241.33' and holding['marked_value']=='360.00'
        assert holding['realized']=='77.33' and holding['unrealized']=='118.67'
        assert not list_investments(db,bob)['assets']
        rejects(409,lambda:delete_latest_trade(asset,holding['trades'][-1]['id'],db,alice))
        latest=holding['trades'][0]['id']
        delete_latest_trade(asset,latest,db,alice)
        rejects(409,lambda:delete_asset(asset,db,alice))
        holding=list_investments(db,alice)['assets'][0]
        for t in holding['trades']:
            # Delete latest only; repeat until empty.
            delete_latest_trade(asset,t['id'],db,alice)
        delete_asset(asset,db,alice)
        assert list_investments(db,alice)['assets']==[]
        assert db.query(Transaction).count()==5, 'No planning change should alter the ledger'
    print('PASS: budget month/category matching and isolation, goals contributions/withdrawals, investment cost basis, sale guard, manual valuation, user permissions, ledger separation')

if __name__=='__main__':run()
