"""Financial accounts and transfers, with database-level ownership constraints."""
from datetime import date, datetime, timezone
from decimal import Decimal
from sqlalchemy import CheckConstraint, Date, DateTime, ForeignKey, ForeignKeyConstraint, Numeric, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column
from backend.models import Base


class Account(Base):
    __tablename__ = "accounts"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    account_type: Mapped[str] = mapped_column(String(20), nullable=False)
    currency: Mapped[str] = mapped_column(String(3), nullable=False, default="USD")
    opening_balance: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False, default=Decimal("0.00"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc))
    # Set by backend/account_lifecycle.py (column added in migration 20261023_0019).
    archived_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    __table_args__ = (
        UniqueConstraint("id", "user_id", name="uq_accounts_id_user_id"),
        CheckConstraint("account_type IN ('checking', 'savings', 'cash')", name="accounts_type_check"),
        CheckConstraint("currency = 'USD'", name="accounts_currency_usd_check"),
    )


class AccountTransfer(Base):
    __tablename__ = "account_transfers"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    source_account_id: Mapped[int] = mapped_column(ForeignKey("accounts.id", ondelete="RESTRICT"), nullable=False)
    destination_account_id: Mapped[int] = mapped_column(ForeignKey("accounts.id", ondelete="RESTRICT"), nullable=False)
    amount: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False)
    transfer_date: Mapped[date] = mapped_column(Date, nullable=False)
    description: Mapped[str | None] = mapped_column(String(500))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc))
    __table_args__ = (
        CheckConstraint("amount > 0", name="account_transfers_amount_check"),
        CheckConstraint("source_account_id <> destination_account_id", name="account_transfers_distinct_check"),
        ForeignKeyConstraint(["source_account_id", "user_id"], ["accounts.id", "accounts.user_id"], name="fk_transfer_source_owner", deferrable=True, initially="DEFERRED"),
        ForeignKeyConstraint(["destination_account_id", "user_id"], ["accounts.id", "accounts.user_id"], name="fk_transfer_destination_owner", deferrable=True, initially="DEFERRED"),
    )
