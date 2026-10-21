"""Private reimbursement tracking. NO bank transfers, notifications or ledger writes.

A claim may reference a user-owned receipt/document or a split expense the
user can access. These references do not disclose private attachments.
"""
from datetime import date, datetime, timezone
from decimal import Decimal
from typing import Literal
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import defer
from backend.auth import CurrentUser, DB
from backend.reimbursement_models import ReimbursementClaim, ReimbursementPayment, ReimbursementActivity
from backend.receipt_models import SmartReceipt
from backend.vault_models import VaultDocument
from backend.split_models import SplitExpense, SplitGroup, SplitMember

router = APIRouter(prefix='/api/reimbursements', tags=['Reimbursements'])


def now():
    return datetime.now(timezone.utc)


class ClaimInput(BaseModel):
    title: str = Field(min_length=2, max_length=160)
    counterparty: str = Field(min_length=2, max_length=120)
    counterparty_type: Literal['person', 'employer', 'insurance', 'other'] = 'person'
    direction: Literal['incoming', 'outgoing'] = 'incoming'
    amount: Decimal = Field(gt=0, max_digits=18, decimal_places=2)
    expense_date: date
    due_date: date | None = None
    workflow: Literal['draft', 'submitted', 'approved', 'denied', 'cancelled'] = 'draft'
    note: str | None = Field(default=None, max_length=500)
    receipt_id: int | None = Field(default=None, gt=0)
    vault_document_id: int | None = Field(default=None, gt=0)
    split_expense_id: int | None = Field(default=None, gt=0)


class ClaimEdit(ClaimInput):
    revision: int = Field(gt=0)


class PaymentInput(BaseModel):
    amount: Decimal = Field(gt=0, max_digits=18, decimal_places=2)
    paid_on: date
    note: str | None = Field(default=None, max_length=250)


def clean(value: str) -> str:
    return ' '.join(value.split())


def amount_str(amount: Decimal) -> str:
    return f'{amount:.2f}'


def owner_claim(db, claim_id: int, user_id: int, lock: bool = False):
    stmt = select(ReimbursementClaim).where(ReimbursementClaim.id == claim_id,
                                             ReimbursementClaim.user_id == user_id)
    if lock:
        stmt = stmt.with_for_update()
    claim = db.scalar(stmt)
    if claim is None:
        raise HTTPException(404, 'Reimbursement not found.')
    return claim


def valid_links(db, user_id: int, data: ClaimInput):
    # An evidence file remains private. Only store references the owner may access.
    if data.receipt_id is not None and not db.scalar(select(SmartReceipt.id).where(
        SmartReceipt.id == data.receipt_id, SmartReceipt.user_id == user_id)):
        raise HTTPException(404, 'Receipt not found in your account.')
    if data.vault_document_id is not None and not db.scalar(select(VaultDocument.id).where(
        VaultDocument.id == data.vault_document_id, VaultDocument.user_id == user_id)):
        raise HTTPException(404, 'Vault document not found in your account.')
    if data.split_expense_id is not None:
        # Must belong to a group created by or joined by the current user.
        membership = select(SplitMember.id).where(
            SplitMember.group_id == SplitGroup.id, SplitMember.user_id == user_id).exists()
        allowed = db.scalar(select(SplitExpense.id).join(SplitGroup, SplitExpense.group_id == SplitGroup.id).where(
            SplitExpense.id == data.split_expense_id,
            (SplitGroup.user_id == user_id) | membership))
        if allowed is None:
            raise HTTPException(404, 'Shared expense not accessible.')


def paid_amount(db, claim_id: int) -> Decimal:
    return Decimal(db.scalar(select(func.coalesce(func.sum(ReimbursementPayment.amount), 0)).where(
        ReimbursementPayment.claim_id == claim_id)) or 0)


def make_entry(claim: ReimbursementClaim, payments: list[ReimbursementPayment], activity=None):
    paid = sum((payment.amount for payment in payments), Decimal('0.00'))
    outstanding = max(Decimal('0.00'), claim.amount - paid)
    if paid >= claim.amount:
        status = 'paid'
    elif paid > 0:
        status = 'partial'
    else:
        status = claim.workflow
    return dict(
        id=claim.id, title=claim.title, counterparty=claim.counterparty,
        counterparty_type=claim.counterparty_type, direction=claim.direction,
        amount=amount_str(claim.amount), paid=amount_str(paid), outstanding=amount_str(outstanding),
        expense_date=claim.expense_date.isoformat(), due_date=claim.due_date.isoformat() if claim.due_date else None,
        workflow=claim.workflow, status=status, note=claim.note,
        receipt_id=claim.receipt_id, vault_document_id=claim.vault_document_id,
        split_expense_id=claim.split_expense_id, revision=claim.revision,
        created_at=claim.created_at.isoformat(), updated_at=claim.updated_at.isoformat(),
        payments=[{'id':p.id,'amount':amount_str(p.amount),'paid_on':p.paid_on.isoformat(),
                   'note':p.note} for p in payments],
        activity=[{'id':a.id,'action':a.action,'description':a.description,
                   'at':a.occurred_at.isoformat()} for a in (activity or [])],
    )


def claim_detail(db, claim: ReimbursementClaim):
    payments = list(db.scalars(select(ReimbursementPayment).where(
        ReimbursementPayment.claim_id == claim.id).order_by(
        ReimbursementPayment.paid_on.desc(), ReimbursementPayment.id.desc())).all())
    activity = list(db.scalars(select(ReimbursementActivity).where(
        ReimbursementActivity.claim_id == claim.id).order_by(ReimbursementActivity.id.desc()).limit(100)).all())
    return make_entry(claim, payments, activity)


def log(db, claim_id: int, action: str, description: str):
    db.add(ReimbursementActivity(claim_id=claim_id, action=action, description=description[:300]))


@router.get('')
def list_claims(db: DB, user: CurrentUser):
    # Bounded, owner-scoped list. Payment totals computed without loading unrelated users.
    claims = list(db.scalars(select(ReimbursementClaim).where(ReimbursementClaim.user_id == user.id)
        .order_by(ReimbursementClaim.updated_at.desc(), ReimbursementClaim.id.desc()).limit(300)).all())
    ids = [r.id for r in claims]
    payments = list(db.scalars(select(ReimbursementPayment).where(
        ReimbursementPayment.claim_id.in_(ids))).all()) if ids else []
    buckets = {i: [] for i in ids}
    for payment in payments:
        buckets[payment.claim_id].append(payment)
    rows = [make_entry(claim, buckets[claim.id]) for claim in claims]
    outstanding_incoming = sum((Decimal(r['outstanding']) for r in rows if r['direction'] == 'incoming'
        and r['workflow'] not in {'denied', 'cancelled'}), Decimal('0.00'))
    outstanding_outgoing = sum((Decimal(r['outstanding']) for r in rows if r['direction'] == 'outgoing'
        and r['workflow'] not in {'denied', 'cancelled'}), Decimal('0.00'))
    received = sum((Decimal(r['paid']) for r in rows if r['direction'] == 'incoming'), Decimal('0.00'))
    return dict(claims=rows, has_more=len(claims) == 300,
                summary=dict(owed_to_you=amount_str(outstanding_incoming),
                    you_owe=amount_str(outstanding_outgoing),
                    received=amount_str(received), total_claims=len(rows)),
                note='Tracking only. Claims and repayments do not change your transaction ledger.')


@router.get('/{claim_id}')
def get_claim(claim_id: int, db: DB, user: CurrentUser):
    return claim_detail(db, owner_claim(db, claim_id, user.id))


@router.post('', status_code=201)
def create_claim(data: ClaimInput, db: DB, user: CurrentUser):
    if len(clean(data.title)) < 2 or len(clean(data.counterparty)) < 2:
        raise HTTPException(422, 'Provide a title and payer name.')
    valid_links(db, user.id, data)
    cleaned = data.model_dump()
    cleaned['title'] = clean(data.title)
    cleaned['counterparty'] = clean(data.counterparty)
    cleaned['note'] = data.note.strip() if data.note else None
    claim = ReimbursementClaim(**cleaned, user_id=user.id)
    db.add(claim)
    db.flush()
    log(db, claim.id, 'created', f'Claim created for {amount_str(claim.amount)}.')
    db.commit()
    return claim_detail(db, claim)


@router.put('/{claim_id}')
def edit_claim(claim_id: int, data: ClaimEdit, db: DB, user: CurrentUser):
    claim = owner_claim(db, claim_id, user.id, lock=True)
    if claim.revision != data.revision:
        raise HTTPException(409, 'This reimbursement changed. Refresh before editing.')
    if len(clean(data.title)) < 2 or len(clean(data.counterparty)) < 2:
        raise HTTPException(422, 'Provide a title and payer name.')
    paid = paid_amount(db, claim.id)
    if data.amount < paid:
        raise HTTPException(409, 'Claim amount cannot be lower than already recorded repayments.')
    if paid and (data.direction != claim.direction or data.workflow in {'denied', 'cancelled'}):
        raise HTTPException(409, 'Undo recorded repayments before changing direction or declining this claim.')
    valid_links(db, user.id, data)
    previous_amount = claim.amount
    previous_workflow = claim.workflow
    for field, value in data.model_dump(exclude={'revision'}).items():
        if field in {'title','counterparty'}: value = clean(value)
        if field == 'note' and value: value = value.strip()
        setattr(claim, field, value)
    claim.revision += 1
    claim.updated_at = now()
    log(db, claim.id, 'edited', f'Updated claim: amount {amount_str(previous_amount)} → {amount_str(claim.amount)}, '
        f'status {previous_workflow} → {claim.workflow}.')
    db.commit()
    return claim_detail(db, claim)


@router.post('/{claim_id}/payments', status_code=201)
def record_payment(claim_id: int, data: PaymentInput, db: DB, user: CurrentUser):
    claim = owner_claim(db, claim_id, user.id, lock=True)
    if claim.workflow in {'denied','cancelled'}:
        raise HTTPException(409, 'Cannot add repayments to a denied or cancelled claim.')
    remaining = claim.amount - paid_amount(db, claim.id)
    if data.amount > remaining:
        raise HTTPException(409, f'Repayment exceeds remaining balance ({amount_str(remaining)}).')
    payment = ReimbursementPayment(claim_id=claim.id, amount=data.amount, paid_on=data.paid_on,
                                   note=data.note.strip() if data.note else None)
    db.add(payment)
    claim.revision += 1
    claim.updated_at = now()
    log(db, claim.id, 'payment', f'Recorded {amount_str(data.amount)} as a repayment.')
    db.commit()
    return claim_detail(db, claim)


@router.delete('/{claim_id}/payments/{payment_id}')
def undo_payment(claim_id: int, payment_id: int, db: DB, user: CurrentUser):
    claim = owner_claim(db, claim_id, user.id, lock=True)
    payment = db.scalar(select(ReimbursementPayment).where(
        ReimbursementPayment.id == payment_id, ReimbursementPayment.claim_id == claim.id))
    if payment is None:
        raise HTTPException(404, 'Repayment not found.')
    amount = payment.amount
    db.delete(payment)
    claim.revision += 1
    claim.updated_at = now()
    log(db, claim.id, 'payment_undone', f'Undo repayment of {amount_str(amount)}.')
    db.commit()
    return claim_detail(db, claim)


@router.delete('/{claim_id}')
def delete_claim(claim_id: int, db: DB, user: CurrentUser):
    claim = owner_claim(db, claim_id, user.id, lock=True)
    if paid_amount(db, claim.id) > 0:
        raise HTTPException(409, 'Undo recorded repayments before deleting this claim.')
    # Explicit child delete works with SQLite as well as PostgreSQL.
    for row in db.scalars(select(ReimbursementActivity).where(ReimbursementActivity.claim_id == claim.id)).all():
        db.delete(row)
    db.delete(claim)
    db.commit()
    return {'deleted': True, 'id': claim_id}
