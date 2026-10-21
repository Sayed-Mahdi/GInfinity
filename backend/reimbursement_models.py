"""Private reimbursement claims and payments; never posts to the bank ledger."""
from datetime import date, datetime, timezone
from decimal import Decimal
from sqlalchemy import CheckConstraint, Date, DateTime, ForeignKey, Numeric, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column
from backend.models import Base


def utc_now():
    return datetime.now(timezone.utc)


class ReimbursementClaim(Base):
    __tablename__ = 'reimbursement_claims'
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    counterparty: Mapped[str] = mapped_column(String(120), nullable=False)
    counterparty_type: Mapped[str] = mapped_column(String(16), nullable=False, default='person')
    direction: Mapped[str] = mapped_column(String(8), nullable=False, default='incoming')
    amount: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False)
    expense_date: Mapped[date] = mapped_column(Date, nullable=False)
    due_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    workflow: Mapped[str] = mapped_column(String(12), nullable=False, default='draft')
    note: Mapped[str | None] = mapped_column(String(500), nullable=True)
    receipt_id: Mapped[int | None] = mapped_column(ForeignKey('smart_receipts.id', ondelete='SET NULL'), nullable=True)
    vault_document_id: Mapped[int | None] = mapped_column(ForeignKey('vault_documents.id', ondelete='SET NULL'), nullable=True)
    split_expense_id: Mapped[int | None] = mapped_column(ForeignKey('split_expenses.id', ondelete='SET NULL'), nullable=True)
    revision: Mapped[int] = mapped_column(nullable=False, default=1)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)
    __table_args__ = (
        CheckConstraint('amount > 0', name='ck_reimbursement_amount_positive'),
        CheckConstraint("direction IN ('incoming','outgoing')", name='ck_reimbursement_direction'),
        CheckConstraint("counterparty_type IN ('person','employer','insurance','other')", name='ck_reimbursement_party_type'),
        CheckConstraint("workflow IN ('draft','submitted','approved','denied','cancelled')", name='ck_reimbursement_workflow'),
    )


class ReimbursementPayment(Base):
    __tablename__ = 'reimbursement_payments'
    id: Mapped[int] = mapped_column(primary_key=True)
    claim_id: Mapped[int] = mapped_column(ForeignKey('reimbursement_claims.id', ondelete='CASCADE'), nullable=False, index=True)
    amount: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False)
    paid_on: Mapped[date] = mapped_column(Date, nullable=False)
    note: Mapped[str | None] = mapped_column(String(250), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)
    __table_args__ = (CheckConstraint('amount > 0', name='ck_reimbursement_payment_positive'),)


class ReimbursementActivity(Base):
    __tablename__ = 'reimbursement_activity'
    id: Mapped[int] = mapped_column(primary_key=True)
    claim_id: Mapped[int] = mapped_column(ForeignKey('reimbursement_claims.id', ondelete='CASCADE'), nullable=False, index=True)
    action: Mapped[str] = mapped_column(String(24), nullable=False)
    description: Mapped[str] = mapped_column(String(300), nullable=False)
    occurred_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)
