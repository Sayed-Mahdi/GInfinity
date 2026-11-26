"""G Split chat integration test. Isolated in-memory SQLite; never touches your data."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from types import ModuleType, SimpleNamespace
from typing import Any
from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column
from sqlalchemy.pool import StaticPool
from fastapi import HTTPException

# Stub real auth dependencies; call production route handlers as separate users.
auth = ModuleType('backend.auth'); auth.DB=Any; auth.CurrentUser=Any;sys.modules['backend.auth']=auth
class Base(DeclarativeBase):pass
class User(Base):
    __tablename__ = 'users'
    id:Mapped[int] = mapped_column(primary_key=True)
class SmartReceipt(Base):
    __tablename__='smart_receipts'
    id:Mapped[int]=mapped_column(primary_key=True)
models=ModuleType('backend.models');models.Base=Base;sys.modules['backend.models']=models
receipts=ModuleType('backend.receipt_models');receipts.SmartReceipt=SmartReceipt;sys.modules['backend.receipt_models']=receipts

from backend.split_api import (create_group, GroupCreate, MemberCreate, add_member, create_invite, InviteCreate,
                               join_invite, InviteJoin, disconnect_member, get_group)
from backend.split_chat_api import (send_chat, list_chat, chat_unread, mark_chat_read, ChatMessageCreate)
from backend.split_chat_models import SplitChatMessage, SplitChatCursor


def reject(code, action):
    try: action()
    except HTTPException as exc: assert exc.status_code == code, (exc.status_code, exc.detail)
    else: raise AssertionError(f'Expected HTTP {code}')


def main():
    engine=create_engine('sqlite+pysqlite://', connect_args={'check_same_thread':False},poolclass=StaticPool)
    @event.listens_for(engine,'connect')
    def fk(conn,_): conn.execute('PRAGMA foreign_keys=ON')
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        db.add_all([User(id=1),User(id=2),User(id=3)]);db.commit()
        owner=SimpleNamespace(id=1);friend=SimpleNamespace(id=2);outsider=SimpleNamespace(id=3)
        created=create_group(GroupCreate(name='Swimming',your_name='Owner',people=['Alex']),db,owner)
        gid=created['id'];mid=created['members'][1]['id']
        reject(404,lambda:list_chat(gid,db,outsider))
        reject(404,lambda:send_chat(gid,ChatMessageCreate(body='Private!'),db,outsider))
        reject(404,lambda:mark_chat_read(gid,db,outsider))
        reject(404,lambda:list_chat(gid,db,friend))
        owner_message=send_chat(gid,ChatMessageCreate(body='Hello Alex'),db,owner)
        assert owner_message['body']=='Hello Alex' and owner_message['mine']
        assert chat_unread(gid,db,owner)['unread_count']==0
        # Unclaimed member names never grant API access.
        assert len(list_chat(gid,db,owner)['messages'])==1
        code=create_invite(gid,InviteCreate(member_id=mid),db,owner)['code']
        join_invite(InviteJoin(code=code),db,friend)
        inbox=list_chat(gid,db,friend)
        assert len(inbox['messages'])==1 and inbox['unread_count']==1 and not inbox['messages'][0]['mine']
        assert mark_chat_read(gid,db,friend)['unread_count']==0
        sent=send_chat(gid,ChatMessageCreate(body='  I will pay tonight  '),db,friend)
        assert sent['body']=='I will pay tonight' and not list_chat(gid,db,owner)['messages'][-1]['mine']
        assert chat_unread(gid,db,owner)['unread_count']==1
        assert mark_chat_read(gid,db,owner)['unread_count']==0
        assert chat_unread(gid,db,friend)['unread_count']==0
        reject(422,lambda:send_chat(gid,ChatMessageCreate(body='   '),db,owner))
        # Two groups with distinct member sets must not leak one group's chat to the other.
        second=create_group(GroupCreate(name='Private trip',your_name='Owner',people=[]),db,owner)
        reject(404,lambda:list_chat(second['id'],db,friend))
        assert list_chat(second['id'],db,owner)['messages']==[]
        disconnect_member(gid,mid,db,owner)
        reject(404,lambda:list_chat(gid,db,friend))
        reject(404,lambda:mark_chat_read(gid,db,friend))
        reject(404,lambda:send_chat(gid,ChatMessageCreate(body='I should not be here'),db,friend))
        assert len(list_chat(gid,db,owner)['messages'])==2
        assert db.query(SplitChatMessage).count()==2
        assert db.query(SplitChatCursor).count()==2
        assert get_group(gid,db,owner)['total_expenses']=='0.00'
        print('PASS: private group chat, invited member access, unread isolation, sender identity, safe content, no cross-group access, revoked member rejection, ledger separation')
if __name__=='__main__':main()
