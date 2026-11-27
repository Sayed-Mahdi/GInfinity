"""Core financial transaction schema. Every record belongs to exactly one user."""
from datetime import date, datetime, timezone
from decimal import Decimal
from sqlalchemy import CheckConstraint, Date, DateTime, ForeignKey, ForeignKeyConstraint, Integer, Numeric, String
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    pass


class Transaction(Base):
    __tablename__ = "transactions"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    account_id: Mapped[int | None] = mapped_column(ForeignKey("accounts.id", ondelete="SET NULL"), nullable=True)
    kind: Mapped[str] = mapped_column(String(10), nullable=False)
    amount: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False)
    category: Mapped[str] = mapped_column(String(100), nullable=False)
    description: Mapped[str | None] = mapped_column(String(500))
    transaction_date: Mapped[date] = mapped_column(Date, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    # Where the entry came from: manual, import (statement), receipt, or bank (copied from a linked
    # bank account, read-only). A manual/imported entry matched to a bank transaction keeps its own
    # source and records the match in plaid_transaction_id.
    source: Mapped[str] = mapped_column(String(10), nullable=False, default="manual", server_default="manual")
    plaid_transaction_id: Mapped[int | None] = mapped_column(ForeignKey("plaid_transactions.id", ondelete="SET NULL"), nullable=True, unique=True)
    plaid_account_id: Mapped[int | None] = mapped_column(ForeignKey("plaid_accounts.id", ondelete="CASCADE"), nullable=True, index=True)
    __table_args__ = (
        # refund = money back from a merchant: reduces spending, never counts as income.
        CheckConstraint("kind IN ('income', 'expense', 'refund')", name="transactions_kind_check"),
        CheckConstraint("source IN ('manual', 'import', 'receipt', 'bank')", name="transactions_source_check"),
        CheckConstraint("amount > 0"),
        ForeignKeyConstraint(["account_id", "user_id"], ["accounts.id", "accounts.user_id"], name="fk_transactions_account_owner", deferrable=True, initially="DEFERRED"),
    )


SPENDING_KINDS = ('expense', 'refund')


def net_spending():
    """SQL amount for spending totals: expenses add, refunds (money back from a merchant) subtract."""
    from sqlalchemy import case
    return case((Transaction.kind == 'expense', Transaction.amount),
                (Transaction.kind == 'refund', -Transaction.amount), else_=0)


# Transaction references plaid_transactions / plaid_accounts, so their models must be registered
# on the same metadata whenever Transaction is used (imported last to avoid a circular import).
import backend.plaid_models  # noqa: E402,F401
