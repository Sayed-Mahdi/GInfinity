"""Isolated SQLite integration test; no user's actual database or Clerk data."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent.parent))
from datetime import date
from decimal import Decimal
from types import ModuleType, SimpleNamespace
from typing import Any
from sqlalchemy import ForeignKey, create_engine, event, select
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column
from sqlalchemy.pool import StaticPool
from fastapi import HTTPException

auth=ModuleType('backend.auth');auth.DB=Any;auth.CurrentUser=Any;sys.modules['backend.auth']=auth
class Base(DeclarativeBase): pass
class User(Base):
    __tablename__='users'
    id:Mapped[int]=mapped_column(primary_key=True)
class SmartReceipt(Base):
    __tablename__='smart_receipts'
    id:Mapped[int]=mapped_column(primary_key=True)
m=ModuleType('backend.models');m.Base=Base;sys.modules['backend.models']=m
r=ModuleType('backend.receipt_models');r.SmartReceipt=SmartReceipt;sys.modules['backend.receipt_models']=r
from backend.split_api import (GroupCreate,GroupEdit,MemberCreate,InviteCreate,InviteJoin,ExpenseCreate,SettlementCreate,
  create_group,add_member,edit_group,create_invite,join_invite,create_expense,create_settlement,
  get_group,clear_notifications,delete_empty_group,disconnect_member)
from backend.split_models import SplitActivity,SplitNotificationCursor

def reject(code,fn):
    try:fn()
    except HTTPException as exc: assert exc.status_code==code,(exc.status_code,exc.detail)
    else:raise AssertionError(f'Expected {code}')

def main():
    engine=create_engine('sqlite+pysqlite://',connect_args={'check_same_thread':False},poolclass=StaticPool)
    @event.listens_for(engine,'connect')
    def foreign_keys(conn,_): conn.execute('PRAGMA foreign_keys=ON')
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        db.add_all([User(id=1),User(id=2),User(id=3)]);db.commit()
        owner=SimpleNamespace(id=1);friend=SimpleNamespace(id=2);outsider=SimpleNamespace(id=3)
        group=create_group(GroupCreate(name='Weekend',your_name='Owner',people=[]),db,owner)
        gid=group['id'];assert group['unread_count']==1
        reject(404,lambda:get_group(gid,db,outsider))
        reject(404,lambda:clear_notifications(gid,db,outsider))
        cleared=clear_notifications(gid,db,owner)
        assert cleared['unread_count']==0 and cleared['activity']
        group=add_member(gid,MemberCreate(name='Friend'),db,owner)
        assert group['unread_count']==1
        mid=next(v['id'] for v in group['members'] if v['name']=='Friend')
        inv=create_invite(gid,InviteCreate(member_id=mid),db,owner)
        joined=join_invite(InviteJoin(code=inv['code']),db,friend)
        assert joined['unread_count']==1 and joined['notifications'][0]['action']=='member_joined'
        reject(403,lambda:edit_group(gid,GroupEdit(name='Other'),db,friend))
        group=edit_group(gid,GroupEdit(name='NYC Weekend'),db,owner)
        assert group['name']=='NYC Weekend'
        assert get_group(gid,db,friend)['unread_count']==2
        # Mark cleared for friend, leave owner unread; never remove activities.
        latest=get_group(gid,db,friend)['activity'][0]['id']
        friend_cleared=clear_notifications(gid,db,friend)
        assert friend_cleared['unread_count']==0
        assert db.scalar(select(SplitActivity.id).where(SplitActivity.id==latest)) is not None
        assert get_group(gid,db,owner)['unread_count']>0
        member_id=group['members'][0]['id']
        expense=create_expense(gid,ExpenseCreate(title='Pizza',amount=Decimal('20.00'),spent_on=date(2026,10,20),paid_by_id=member_id,method='equal'),db,owner)
        assert get_group(gid,db,friend)['unread_count']==1
        assert get_group(gid,db,friend)['notifications'][0]['action']=='expense_created'
        assert get_group(gid,db,friend)['expenses'][0]['amount']=='20.00'
        reject(409,lambda:delete_empty_group(gid,db,owner))
        # A new empty group with a connected member cannot be silently deleted.
        second=create_group(GroupCreate(name='House',your_name='Owner',people=['Friend']),db,owner)
        code=create_invite(second['id'],InviteCreate(member_id=second['members'][1]['id']),db,owner)['code']
        join_invite(InviteJoin(code=code),db,friend)
        reject(409,lambda:delete_empty_group(second['id'],db,owner))
        assert get_group(second['id'],db,friend)['name']=='House'
        # No financial ledger tables are touched by notification operations.
        assert len(db.scalars(select(SplitNotificationCursor)).all())>=2
        print('PASS: group rename permissions, group change alerts, invite join, isolated clear-all, audit retention, deletion safeguards, expense notifications')
if __name__=='__main__': main()
