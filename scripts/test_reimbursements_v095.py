"""Offline reimbursement integration checks, isolated SQLite; does not touch your real database."""
import sys
from datetime import date
from decimal import Decimal
from pathlib import Path
from types import ModuleType, SimpleNamespace
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from fastapi import HTTPException
from sqlalchemy import ForeignKey, Numeric, create_engine, event
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column
from sqlalchemy.pool import StaticPool

fake_auth=ModuleType('backend.auth')
fake_auth.CurrentUser = Any; fake_auth.DB = Any
sys.modules['backend.auth'] = fake_auth

class Base(DeclarativeBase): pass
class User(Base):
    __tablename__='users'
    id:Mapped[int]=mapped_column(primary_key=True)
class SmartReceipt(Base):
    __tablename__='smart_receipts'
    id:Mapped[int]=mapped_column(primary_key=True)
    user_id:Mapped[int]=mapped_column(ForeignKey('users.id'))
class VaultDocument(Base):
    __tablename__='vault_documents'
    id:Mapped[int]=mapped_column(primary_key=True)
    user_id:Mapped[int]=mapped_column(ForeignKey('users.id'))
class SplitGroup(Base):
    __tablename__='split_groups'
    id:Mapped[int]=mapped_column(primary_key=True)
    user_id:Mapped[int]=mapped_column(ForeignKey('users.id'))
class SplitMember(Base):
    __tablename__='split_members'
    id:Mapped[int]=mapped_column(primary_key=True)
    group_id:Mapped[int]=mapped_column(ForeignKey('split_groups.id'))
    user_id:Mapped[int|None]=mapped_column(ForeignKey('users.id'),nullable=True)
class SplitExpense(Base):
    __tablename__='split_expenses'
    id:Mapped[int]=mapped_column(primary_key=True)
    group_id:Mapped[int]=mapped_column(ForeignKey('split_groups.id'))

for mod_name, vars in {
    'backend.models': {'Base':Base},
    'backend.receipt_models': {'SmartReceipt': SmartReceipt},
    'backend.vault_models': {'VaultDocument':VaultDocument},
    'backend.split_models': {'SplitExpense':SplitExpense,'SplitGroup':SplitGroup,'SplitMember':SplitMember},
}.items():
    module=ModuleType(mod_name)
    for name,value in vars.items():setattr(module,name,value)
    sys.modules[mod_name]=module

from backend.reimbursements_api import (
    ClaimInput,ClaimEdit,PaymentInput,create_claim,edit_claim,list_claims,get_claim,
    record_payment,undo_payment,delete_claim,
)
from backend.reimbursement_models import ReimbursementClaim,ReimbursementPayment,ReimbursementActivity


def payload(**updates):
    values=dict(title='Airport taxi',counterparty='Company',counterparty_type='employer',
                direction='incoming',amount='120.00',expense_date='2026-10-20',
                due_date='2026-11-01',workflow='submitted',note='Business trip',
                receipt_id=100,vault_document_id=200,split_expense_id=300)
    values.update(updates)
    return ClaimInput(**values)


def rejects(status,fn):
    try:fn()
    except HTTPException as exc:assert exc.status_code==status,(status,exc.status_code,exc.detail)
    else:raise AssertionError(f'Expected HTTP {status}')


def main():
    engine=create_engine('sqlite+pysqlite://',connect_args={'check_same_thread':False},poolclass=StaticPool)
    @event.listens_for(engine,'connect')
    def fk(connection,record):connection.execute('PRAGMA foreign_keys=ON')
    Base.metadata.create_all(engine)
    alice,bob=SimpleNamespace(id=1),SimpleNamespace(id=2)
    with Session(engine) as db:
        db.add_all([User(id=1),User(id=2)]);db.flush()
        db.add_all([SmartReceipt(id=100,user_id=1),SmartReceipt(id=101,user_id=2),
                    VaultDocument(id=200,user_id=1),VaultDocument(id=201,user_id=2),
                    SplitGroup(id=11,user_id=2),SplitGroup(id=12,user_id=2)])
        db.flush()
        db.add(SplitMember(id=1,group_id=11,user_id=1));db.flush()
        db.add_all([SplitExpense(id=300,group_id=11),SplitExpense(id=301,group_id=12)])
        db.commit()
        created=create_claim(payload(),db,alice)
        assert created['amount']=='120.00' and created['paid']=='0.00' and created['status']=='submitted'
        assert created['receipt_id']==100 and created['vault_document_id']==200 and created['split_expense_id']==300
        assert len(list_claims(db,alice)['claims'])==1 and not list_claims(db,bob)['claims']
        rejects(404,lambda:get_claim(created['id'],db,bob))
        rejects(404,lambda:create_claim(payload(receipt_id=101),db,alice))
        rejects(404,lambda:create_claim(payload(vault_document_id=201),db,alice))
        rejects(404,lambda:create_claim(payload(split_expense_id=301),db,alice))
        payment=record_payment(created['id'],PaymentInput(amount='40.25',paid_on=date(2026,10,20)),db,alice)
        assert payment['paid']=='40.25' and payment['outstanding']=='79.75' and payment['status']=='partial'
        assert list_claims(db,alice)['summary']['owed_to_you']=='79.75'
        rejects(409,lambda:record_payment(created['id'],PaymentInput(amount='80.00',paid_on=date(2026,10,20)),db,alice))
        rejects(404,lambda:record_payment(created['id'],PaymentInput(amount='2.00',paid_on=date(2026,10,20)),db,bob))
        rejects(409,lambda:edit_claim(created['id'],ClaimEdit(**payload(amount='39.00').model_dump(),revision=2),db,alice))
        rejects(409,lambda:edit_claim(created['id'],ClaimEdit(**payload().model_dump(),revision=1),db,alice))
        rejects(409,lambda:edit_claim(created['id'],ClaimEdit(**payload(workflow='denied').model_dump(),revision=2),db,alice))
        second=record_payment(created['id'],PaymentInput(amount='79.75',paid_on=date(2026,10,21),note='Zelle'),db,alice)
        assert second['outstanding']=='0.00' and second['status']=='paid'
        assert list_claims(db,alice)['summary']['received']=='120.00'
        rejects(409,lambda:delete_claim(created['id'],db,alice))
        undo_payment(created['id'],second['payments'][0]['id'],db,alice)
        assert get_claim(created['id'],db,alice)['status']=='partial'
        remaining=get_claim(created['id'],db,alice)['payments']
        undo_payment(created['id'],remaining[0]['id'],db,alice)
        changed=edit_claim(created['id'],ClaimEdit(**payload(amount='90.00',workflow='approved').model_dump(),revision=get_claim(created['id'],db,alice)['revision']),db,alice)
        assert changed['amount']=='90.00' and changed['workflow']=='approved' and len(changed['activity'])>=5
        outgoing=create_claim(payload(title='I owe for dinner',counterparty='Chris',direction='outgoing',
                                      receipt_id=None,vault_document_id=None,split_expense_id=None),db,alice)
        assert list_claims(db,alice)['summary']['you_owe']=='120.00'
        rejects(404,lambda:delete_claim(outgoing['id'],db,bob))
        delete_claim(outgoing['id'],db,alice)
        assert get_claim(created['id'],db,alice)['id']==created['id']
        # No integration path creates a financial transaction or a split settlement.
        assert {t.name for t in Base.metadata.tables.values()}.isdisjoint({'transactions','split_settlements'})
    print('PASS: reimbursement owner scope, receipt/Vault/Split permissions, claim edits, revisions, partial/full repayments, overpayment guard, audit, deletion, ledger isolation')

if __name__=='__main__':main()
