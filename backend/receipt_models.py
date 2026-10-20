"""Owner-scoped, reviewed receipt facts. Raw uploaded files are never persisted."""
from datetime import date, datetime, timezone
from decimal import Decimal

from sqlalchemy import CheckConstraint, Date, DateTime, ForeignKey, Integer, Numeric, String, UniqueConstraint, LargeBinary, JSON
from sqlalchemy.orm import Mapped, mapped_column

from backend.models import Base


class SmartReceipt(Base):
    __tablename__ = 'smart_receipts'

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), nullable=False, index=True)
    sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    merchant: Mapped[str] = mapped_column(String(120), nullable=False)
    purchase_date: Mapped[date] = mapped_column(Date, nullable=False)
    total: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False)
    tax: Mapped[Decimal | None] = mapped_column(Numeric(18, 2), nullable=True)
    category: Mapped[str] = mapped_column(String(100), nullable=False)
    note: Mapped[str | None] = mapped_column(String(500))
    transaction_id: Mapped[int | None] = mapped_column(ForeignKey('transactions.id', ondelete='SET NULL'), nullable=True)
    # New in Smart Receipts v2.
    # Existing receipts retain NULL for these fields.
    file_content: Mapped[bytes | None] = mapped_column(LargeBinary, nullable=True)
    file_mime: Mapped[str | None] = mapped_column(String(30), nullable=True)
    items: Mapped[list | None] = mapped_column(JSON, nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False,
        default=lambda: datetime.now(timezone.utc))

    __table_args__ = (
        UniqueConstraint('user_id', 'sha256', name='uq_smart_receipts_owner_sha256'),
        UniqueConstraint('user_id', 'transaction_id', name='uq_smart_receipts_owner_transaction'),
        CheckConstraint('total > 0', name='smart_receipt_total_positive'),
        CheckConstraint('tax IS NULL OR tax >= 0', name='smart_receipt_tax_nonnegative'),
    )
