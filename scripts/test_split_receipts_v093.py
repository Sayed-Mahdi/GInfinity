"""v0.9.3 receipt sharing: in-memory isolated integration tests without touching user data.
Usage: python scripts/test_split_receipts_v093.py
"""
import asyncio
import io
import sys
from datetime import date
from hashlib import sha256
from decimal import Decimal
from pathlib import Path
from types import ModuleType, SimpleNamespace
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from fastapi import HTTPException
from starlette.datastructures import UploadFile
from sqlalchemy import ForeignKey, create_engine, event, select
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column
from sqlalchemy.pool import StaticPool

auth = ModuleType('backend.auth')
auth.DB = Any
auth.CurrentUser = Any
sys.modules['backend.auth'] = auth

class Base(DeclarativeBase): pass
class User(Base):
    __tablename__ = 'users'
    id: Mapped[int] = mapped_column(primary_key=True)
class SmartReceipt(Base):
    __tablename__ = 'smart_receipts'
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id'))
    sha256: Mapped[str] = mapped_column(nullable=True)
    merchant: Mapped[str] = mapped_column(default='Test merchant')
    purchase_date: Mapped[date] = mapped_column(default=date(2026,10,20))
    total: Mapped[Decimal] = mapped_column(default=Decimal('20.00'))
    tax: Mapped[Decimal|None] = mapped_column(nullable=True)
    category: Mapped[str] = mapped_column(default='Shared expense')
    note: Mapped[str|None] = mapped_column(nullable=True)
    transaction_id: Mapped[int|None] = mapped_column(nullable=True)
    file_content: Mapped[bytes|None] = mapped_column(nullable=True)
    file_mime: Mapped[str|None] = mapped_column(nullable=True)
    items: Mapped[list|None] = mapped_column(nullable=True, type_=__import__('sqlalchemy').JSON)

m=ModuleType('backend.models');m.Base=Base;sys.modules['backend.models']=m
r=ModuleType('backend.receipt_models');r.SmartReceipt=SmartReceipt;sys.modules['backend.receipt_models']=r
from backend.split_models import SplitActivity
from backend.split_api import (
    GroupCreate, ExpenseCreate, ExpenseEdit, InviteCreate, InviteJoin,
    create_group, create_expense, create_invite, join_invite,
    create_uploaded_expense, update_uploaded_expense, update_expense,
    group_receipt_file, get_group, read_split_upload,
)

PNG_A=b'\x89PNG\r\n\x1a\n'+b'fake-image-a'
PNG_B=b'\x89PNG\r\n\x1a\n'+b'fake-image-b'

def upload(body, filename='receipt.png'):
    return UploadFile(io.BytesIO(body), filename=filename)

def reject(status, fn):
    try:fn()
    except HTTPException as e:assert e.status_code==status,(e.status_code,e.detail)
    else:raise AssertionError(f'Expected {status}')

async def main():
    engine=create_engine('sqlite+pysqlite://',connect_args={'check_same_thread':False},poolclass=StaticPool)
    @event.listens_for(engine,'connect')
    def fk(dbapi,_):dbapi.execute('PRAGMA foreign_keys=ON')
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        db.add_all(User(id=i) for i in [1,2,3]);db.commit()
        alice,bob,charlie=[SimpleNamespace(id=i) for i in [1,2,3]]
        group=create_group(GroupCreate(name='Friends',your_name='Alice',people=['Bob']),db,alice)
        gid=group['id'];mids=[x['id'] for x in group['members']]
        code=create_invite(gid,InviteCreate(member_id=mids[1]),db,alice)['code']
        join_invite(InviteJoin(code=code),db,bob)
        payload=ExpenseCreate(title='Dinner',amount=Decimal('60.00'),spent_on=date(2026,10,20),paid_by_id=mids[0],method='equal')
        group=await create_uploaded_expense(gid,payload.model_dump_json(),upload(PNG_A),db,alice,save_to_vault=False)
        eid=group['expenses'][0]['id']
        assert group['expenses'][0]['has_group_receipt'] and group['expenses'][0]['receipt_id'] is None
        assert group_receipt_file(gid,eid,db,bob).body==PNG_A
        reject(404,lambda:group_receipt_file(gid,eid,db,charlie))
        assert db.scalar(select(SmartReceipt.id)) is None, 'Group upload should not auto-save in vault'
        # Selecting an existing private receipt copies just that image into group access.
        db.add(SmartReceipt(id=7,user_id=alice.id,sha256=sha256(PNG_B).hexdigest(),
                            merchant='Shop',purchase_date=date(2026,10,20),total=Decimal('40.00'),
                            file_content=PNG_B,file_mime='image/png',items=[]))
        db.commit()
        from_saved=ExpenseCreate(title='Dinner with tip',amount=Decimal('42.00'),
              spent_on=date(2026,10,20),paid_by_id=mids[0],method='equal',receipt_id=7)
        same_group=create_expense(gid,from_saved,db,alice)
        second=next(x for x in same_group['expenses'] if x['receipt_id']==7)
        assert second['has_group_receipt']
        assert group_receipt_file(gid,second['id'],db,bob).body==PNG_B
        reject(409,lambda:create_expense(gid,from_saved,db,alice))
        # New uploaded expense remains first item's ID and has its original snapshot.
        # Change amount without unlinking existing uploaded receipt.
        edit=ExpenseEdit(**{**payload.model_dump(),"amount":Decimal("90.00")},revision=1)
        group=update_expense(gid,eid,edit,db,bob)
        assert next(x for x in group['expenses'] if x['id']==eid)['revision']==2
        assert next(x for x in group['expenses'] if x['id']==eid)['has_group_receipt']
        assert group['total_expenses']=='132.00'
        assert group_receipt_file(gid,eid,db,alice).body==PNG_A
        # Replace attachment, opt in to private vault; all other users can view only the group copy.
        next_edit=ExpenseEdit(**{**payload.model_dump(),"amount":Decimal("90.00")},revision=2)
        group=await update_uploaded_expense(gid,eid,next_edit.model_dump_json(),upload(PNG_B),db,bob,save_to_vault=True)
        assert next(x for x in group['expenses'] if x['id']==eid)['revision']==3
        # Saving a personal vault copy does not implicitly link a private receipt ID.
        assert next(x for x in group['expenses'] if x['id']==eid)['receipt_id'] is None
        assert group_receipt_file(gid,eid,db,alice).body==PNG_B
        private=db.scalar(select(SmartReceipt).where(SmartReceipt.user_id==bob.id))
        assert private and private.file_content==PNG_B and private.total==Decimal('90.00')
        assert db.scalar(select(SmartReceipt).where(SmartReceipt.user_id==alice.id)) is not None
        assert any(a.action=='expense_edited' for a in db.scalars(select(SplitActivity).where(SplitActivity.group_id==gid)))
        # The private vault total can differ after a split amount edit; no forced unlink.
        edit2=ExpenseEdit(**{**payload.model_dump(),"receipt_id":private.id,"amount":Decimal("99.00")},revision=3)
        group=update_expense(gid,eid,edit2,db,bob)
        assert next(x for x in group['expenses'] if x['id']==eid)['amount']=='99.00'
        assert next(x for x in group['expenses'] if x['id']==eid)['has_group_receipt']
        assert private.total==Decimal('90.00')
        # File signature, size, ownership, removal and revision protections.
        try:await read_split_upload(upload(b'notreallypng'))
        except HTTPException as e:assert e.status_code==422
        else:raise AssertionError('Invalid image accepted')
        try:await read_split_upload(upload(PNG_A+b'x'*(5*1024*1024)))
        except HTTPException as e:assert e.status_code==413
        else:raise AssertionError('Oversized image accepted')
        reject(409,lambda:update_expense(gid,eid,edit2,db,alice))
        reject(404,lambda:group_receipt_file(gid,eid,db,charlie))
        clear=ExpenseEdit(**{**payload.model_dump(),"amount":Decimal("99.00"),"remove_receipt":True},revision=4)
        group=update_expense(gid,eid,clear,db,alice)
        assert not next(x for x in group['expenses'] if x['id']==eid)['has_group_receipt'] and next(x for x in group['expenses'] if x['id']==eid)['receipt_id'] is None
        reject(404,lambda:group_receipt_file(gid,eid,db,bob))
        # Regression: same receipt exists in Alice's vault AND is already used
        # through the explicit saved-receipt flow in this group. Opting into the
        # private vault for a direct group upload must NOT reapply that same ID.
        # It must preserve the shared file, and it must not clone the vault row.
        other_payload=ExpenseCreate(title='Another payment', amount=Decimal('12.00'),
              spent_on=date(2026,10,20), paid_by_id=mids[0], method='equal')
        group=await create_uploaded_expense(gid,other_payload.model_dump_json(),upload(PNG_B),db,alice,save_to_vault=True)
        added=next(x for x in group['expenses'] if x['title']=='Another payment')
        assert added['has_group_receipt'] and added['receipt_id'] is None
        assert group_receipt_file(gid,added['id'],db,bob).body==PNG_B
        assert len(db.scalars(select(SmartReceipt).where(SmartReceipt.user_id==alice.id)).all())==1
        # Explicitly choosing the already-linked saved receipt still rejects a
        # second use of that same saved-receipt ID in the group.
        reject(409,lambda:create_expense(gid,from_saved,db,alice))
        # Editing a different uploaded receipt must also permit private archival
        # even when its bytes match an already-linked personal receipt.
        group=await create_uploaded_expense(gid,other_payload.model_dump_json(),upload(PNG_A),db,alice,save_to_vault=False)
        third=max(group['expenses'], key=lambda item:item['id'])
        update_payload=ExpenseEdit(**other_payload.model_dump(), revision=third['revision'])
        group=await update_uploaded_expense(gid,third['id'],update_payload.model_dump_json(),upload(PNG_B),db,alice,save_to_vault=True)
        updated=next(x for x in group['expenses'] if x['id']==third['id'])
        assert updated['receipt_id'] is None and updated['has_group_receipt'] and updated['revision']==2
        assert group_receipt_file(gid,third['id'],db,bob).body==PNG_B
        print('PASS: uploaded group receipt + private vault together, existing vault reuse on create/edit, saved-receipt duplicate guard, cross-account sharing, amount edits, audit, removal, permissions, file validation')

if __name__=='__main__':asyncio.run(main())
