"""Private, local G Split accounting entities. Not part of the transaction ledger."""
from datetime import date, datetime, timezone
from decimal import Decimal

from sqlalchemy import Boolean, CheckConstraint, Date, DateTime, ForeignKey, Numeric, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from backend.models import Base


def utc_now():
    return datetime.now(timezone.utc)


class SplitGroup(Base):
    __tablename__ = "split_groups"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)


class SplitMember(Base):
    __tablename__ = "split_members"
    id: Mapped[int] = mapped_column(primary_key=True)
    group_id: Mapped[int] = mapped_column(ForeignKey("split_groups.id", ondelete="CASCADE"), index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    is_self: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    __table_args__ = (UniqueConstraint("group_id", "name", name="uq_split_group_member_name"),)


class SplitExpense(Base):
    __tablename__ = "split_expenses"
    id: Mapped[int] = mapped_column(primary_key=True)
    group_id: Mapped[int] = mapped_column(ForeignKey("split_groups.id", ondelete="CASCADE"), index=True, nullable=False)
    paid_by_id: Mapped[int] = mapped_column(ForeignKey("split_members.id", ondelete="RESTRICT"), nullable=False)
    receipt_id: Mapped[int | None] = mapped_column(ForeignKey("smart_receipts.id", ondelete="SET NULL"), nullable=True)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    amount: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False)
    spent_on: Mapped[date] = mapped_column(Date, nullable=False)
    split_method: Mapped[str] = mapped_column(String(12), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    __table_args__ = (
        CheckConstraint("amount > 0", name="ck_split_expense_amount_positive"),
        CheckConstraint("split_method IN ('equal','custom','percentage')", name="ck_split_expense_method"),
    )


class SplitShare(Base):
    __tablename__ = "split_shares"
    id: Mapped[int] = mapped_column(primary_key=True)
    expense_id: Mapped[int] = mapped_column(ForeignKey("split_expenses.id", ondelete="CASCADE"), nullable=False, index=True)
    member_id: Mapped[int] = mapped_column(ForeignKey("split_members.id", ondelete="RESTRICT"), nullable=False)
    amount: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False)
    __table_args__ = (
        UniqueConstraint("expense_id", "member_id", name="uq_split_expense_member"),
        CheckConstraint("amount >= 0", name="ck_split_share_amount_nonnegative"),
    )


class SplitSettlement(Base):
    __tablename__ = "split_settlements"
    id: Mapped[int] = mapped_column(primary_key=True)
    group_id: Mapped[int] = mapped_column(ForeignKey("split_groups.id", ondelete="CASCADE"), nullable=False, index=True)
    from_member_id: Mapped[int] = mapped_column(ForeignKey("split_members.id", ondelete="RESTRICT"), nullable=False)
    to_member_id: Mapped[int] = mapped_column(ForeignKey("split_members.id", ondelete="RESTRICT"), nullable=False)
    amount: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False)
    settled_on: Mapped[date] = mapped_column(Date, nullable=False)
    note: Mapped[str | None] = mapped_column(String(200), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    __table_args__ = (
        CheckConstraint("amount > 0", name="ck_split_settlement_amount_positive"),
        CheckConstraint("from_member_id <> to_member_id", name="ck_split_settlement_distinct"),
    )
