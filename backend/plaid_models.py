"""Sandbox-only Plaid data is isolated from StalkMoney's manual ledger."""
from datetime import datetime, timezone
from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Integer, Numeric, String, Text, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column

# Reuse StalkMoney V2's SQLAlchemy metadata so users.id can be resolved.
from backend.models import Base as PlaidBase

class PlaidItem(PlaidBase):
    __tablename__ = "plaid_items"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    plaid_item_id: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    access_token_encrypted: Mapped[str] = mapped_column(Text, nullable=False)
    institution_name: Mapped[str] = mapped_column(String(140), nullable=False, default="Linked institution")
    institution_id: Mapped[str | None] = mapped_column(String(100), nullable=True)
    cursor: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    last_checked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_transactions_sync_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # 'sandbox' (Plaid test banks) or 'production' (real banks, e.g. the Plaid Trial plan).
    environment: Mapped[str] = mapped_column(String(12), nullable=False, default="sandbox", server_default="sandbox")

class PlaidAccount(PlaidBase):
    __tablename__ = "plaid_accounts"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    item_id: Mapped[int] = mapped_column(Integer, ForeignKey("plaid_items.id", ondelete="CASCADE"), nullable=False, index=True)
    plaid_account_id: Mapped[str] = mapped_column(String(255), nullable=False, unique=True)
    name: Mapped[str] = mapped_column(String(150), nullable=False)
    mask: Mapped[str | None] = mapped_column(String(8), nullable=True)
    account_type: Mapped[str] = mapped_column(String(30), nullable=False)
    subtype: Mapped[str | None] = mapped_column(String(50), nullable=True)
    currency: Mapped[str] = mapped_column(String(3), nullable=False, default="USD")
    current_balance: Mapped[float | None] = mapped_column(Numeric(18, 2), nullable=True)
    available_balance: Mapped[float | None] = mapped_column(Numeric(18, 2), nullable=True)
    checked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # Copy this account's transactions into the ledger (Overview, Budgets, Analytics, G AI).
    # On by default for real banks, off for test banks so sample data never mixes in unasked.
    include_in_totals: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")

class PlaidTransaction(PlaidBase):
    __tablename__ = "plaid_transactions"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    item_id: Mapped[int] = mapped_column(Integer, ForeignKey("plaid_items.id", ondelete="CASCADE"), nullable=False, index=True)
    plaid_transaction_id: Mapped[str] = mapped_column(String(255), nullable=False, unique=True)
    plaid_account_id: Mapped[str] = mapped_column(String(255), nullable=False)
    name: Mapped[str] = mapped_column(String(500), nullable=False)
    merchant_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    amount: Mapped[float] = mapped_column(Numeric(18, 2), nullable=False)
    posted_on: Mapped[datetime] = mapped_column(Date, nullable=False)
    pending: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    category: Mapped[str | None] = mapped_column(String(100), nullable=True)
    detailed_category: Mapped[str | None] = mapped_column(String(120), nullable=True)
    # The customer's own choices, kept across re-syncs.
    user_category: Mapped[str | None] = mapped_column(String(100), nullable=True)
    hidden: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")

class PlaidLinkSession(PlaidBase):
    __tablename__ = "plaid_link_sessions"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    nonce_hash: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    consumed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
