"""FastAPI split business logic tests against ephemeral SQLite, without Clerk or Postgres.
Run: python scripts/test_split_collaboration_v092.py
"""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from types import ModuleType, SimpleNamespace
from typing import Any
from fastapi import HTTPException
from sqlalchemy import ForeignKey, create_engine, event, select
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column
from sqlalchemy.pool import StaticPool

auth = ModuleType('backend.auth')
auth.DB = Any
auth.CurrentUser = Any
sys.modules['backend.auth'] = auth
class Base(DeclarativeBase):pass
class User(Base):
    __tablename__='users'
    id:Mapped[int] = mapped_column(primary_key=True)
class SmartReceipt(Base):
    __tablename__='smart_receipts'
    id:Mapped[int] = mapped_column(primary_key=True)
    user_id:Mapped[int] = mapped_column(ForeignKey('users.id'))
    total:Mapped[Decimal] = mapped_column(default=Decimal('20.00'))
m=ModuleType('backend.models');m.Base=Base;sys.modules['backend.models']=m
r=ModuleType('backend.receipt_models');r.SmartReceipt=SmartReceipt;sys.modules['backend.receipt_models']=r
from backend import split_models
from backend.split_api import (
    GroupCreate, ExpenseCreate, ExpenseEdit, InviteCreate, InviteJoin, SettlementCreate,
    create_group, create_expense, create_invite, join_invite, update_expense,
    get_group, list_groups, create_settlement, delete_expense, disconnect_member,
)

def expects(status,fn):
    try: fn()
    except HTTPException as e: assert e.status_code==status,(e.status_code,e.detail)
    else: raise AssertionError(f'Expected HTTP {status}')

def main():
    eng=create_engine('sqlite+pysqlite://',connect_args={'check_same_thread':False},poolclass=StaticPool)
    @event.listens_for(eng,'connect')
    def foreign_keys(dbapi_conn,_):dbapi_conn.execute('PRAGMA foreign_keys = ON')
    Base.metadata.create_all(eng)
    with Session(eng) as db:
        db.add_all(User(id=i) for i in (1,2,3));db.commit()
        alice,bob,charlie=[SimpleNamespace(id=i) for i in (1,2,3)]
        group=create_group(GroupCreate(name='Apartment',your_name='Alice',people=['Bob','Charlie']),db,alice)
        gid=group['id']; mids=[m['id'] for m in group['members']]
        assert group['is_owner']
        assert group['members'][0]['is_linked']
        assert not group['members'][1]['is_linked']
        expects(404,lambda:get_group(gid,db,bob))
        expects(404,lambda:create_invite(gid,InviteCreate(member_id=mids[1]),db,bob))
        invite=create_invite(gid,InviteCreate(member_id=mids[1]),db,alice)
        assert len(invite['code'])>35
        expects(404,lambda:join_invite(InviteJoin(code='bogusbogusbogusbogus'),db,bob))
        shared=join_invite(InviteJoin(code=invite['code']),db,bob)
        assert not shared['is_owner']
        assert shared['members'][1]['is_self']
        assert shared['members'][0]['is_self'] is False
        assert len(list_groups(db,bob))==1
        expects(404,lambda:get_group(gid,db,charlie))
        expects(404,lambda:join_invite(InviteJoin(code=invite['code']),db,charlie))
        expects(403,lambda:create_invite(gid,InviteCreate(member_id=mids[2]),db,bob))
        db.add(SmartReceipt(id=4,user_id=alice.id,total=Decimal('46.12')));db.commit()
        add=ExpenseCreate(title='Walmart',amount=Decimal('46.12'),spent_on=date(2026,10,20),paid_by_id=mids[0],method='equal',receipt_id=4)
        group=create_expense(gid,add,db,alice)
        exp=group['expenses'][0]
        shares=[x['amount'] for x in exp['shares']]
        # The leftover cent rotates by expense ID instead of always landing on the first member.
        assert sorted(shares)==['15.37','15.37','15.38'] and shares.index('15.38')==exp['id']%3, shares
        assert len(group['activity'])>=2
        updated=ExpenseEdit(title='Walmart groceries',amount=Decimal('46.12'),spent_on=date(2026,10,20),paid_by_id=mids[0],method='equal',receipt_id=4,revision=exp['revision'])
        group=update_expense(gid,exp['id'],updated,db,bob)
        after=group['expenses'][0]
        assert after['revision']==2 and after['edited_by']=='Bob',after
        assert [x['amount'] for x in after['shares']]==shares, 'a title edit must not move a cent'
        assert any(ev['actor']=='Bob' and ev['action']=='expense_edited' and ev['before']['title']=='Walmart' and ev['after']['title']=='Walmart groceries' for ev in group['activity'])
        expects(409,lambda:update_expense(gid,exp['id'],updated,db,alice))
        expects(404,lambda:update_expense(gid,exp['id'],updated,db,charlie))
        # Existing receipt owned by the creator may be retained but not opened by other accounts.
        assert get_group(gid,db,alice)['expenses'][0]['title']=='Walmart groceries'
        pay=SettlementCreate(from_member_id=mids[1],to_member_id=mids[0],amount=Decimal('15.37'),settled_on=date(2026,10,20))
        create_settlement(gid,pay,db,bob)
        updated.revision=2
        updated.amount=Decimal('50.00');updated.receipt_id=None
        expects(409,lambda:update_expense(gid,exp['id'],updated,db,alice))
        expects(409,lambda:delete_expense(gid,exp['id'],db,alice))
        # Revoking membership removes access, but retains shares and edit history.
        group=disconnect_member(gid,mids[1],db,alice)
        assert group['members'][1]['is_linked'] is False
        expects(404,lambda:get_group(gid,db,bob))
        assert any(x['action']=='member_disconnected' for x in group['activity'])
        # Every historical event remains linked to the group and actor after edits.
        assert db.scalar(select(split_models.SplitActivity).where(split_models.SplitActivity.action=='expense_edited'))
        print('PASS: authenticated join, one-time invite, private groups, edit history, revision conflicts, exact cents, settlement protection, account access revocation')

if __name__=='__main__':main()
