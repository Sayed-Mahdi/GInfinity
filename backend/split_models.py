"""Private, local G Split accounting entities. Not part of the transaction ledger."""
from datetime import date, datetime, timezone
from decimal import Decimal

from sqlalchemy import Boolean, CheckConstraint, Date, DateTime, ForeignKey, Numeric, String, UniqueConstraint, LargeBinary
from sqlalchemy.orm import Mapped, mapped_column

from backend.models import Base


def utc_now():
    return datetime.now(timezone.utc)


class SplitGroup(Base):
    __tablename__ = "split_groups"
    id: Mapped[int] = mapped_column(primary_key=True)
    # RESTRICT: account deletion hands shared groups to another member first (migration 0023).
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)


class SplitMember(Base):
    __tablename__ = "split_members"
    id: Mapped[int] = mapped_column(primary_key=True)
    group_id: Mapped[int] = mapped_column(ForeignKey("split_groups.id", ondelete="CASCADE"), index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    is_self: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    __table_args__ = (UniqueConstraint("group_id", "name", name="uq_split_group_member_name"),
                      UniqueConstraint("group_id", "user_id", name="uq_split_group_member_account"))


class SplitExpense(Base):
    __tablename__ = "split_expenses"
    id: Mapped[int] = mapped_column(primary_key=True)
    group_id: Mapped[int] = mapped_column(ForeignKey("split_groups.id", ondelete="CASCADE"), index=True, nullable=False)
    paid_by_id: Mapped[int] = mapped_column(ForeignKey("split_members.id", ondelete="RESTRICT"), nullable=False)
    receipt_id: Mapped[int | None] = mapped_column(ForeignKey("smart_receipts.id", ondelete="SET NULL"), nullable=True)
    # A dedicated GROUP-SCOPED copy. Members never gain access to the owner's receipt vault.
    receipt_file_content: Mapped[bytes | None] = mapped_column(LargeBinary, nullable=True)
    receipt_file_mime: Mapped[str | None] = mapped_column(String(32), nullable=True)
    receipt_filename: Mapped[str | None] = mapped_column(String(140), nullable=True)
    receipt_uploaded_by_user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    receipt_uploaded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    amount: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False)
    spent_on: Mapped[date] = mapped_column(Date, nullable=False)
    split_method: Mapped[str] = mapped_column(String(12), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    revision: Mapped[int] = mapped_column(default=1, nullable=False)
    edited_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    edited_by_user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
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


# G Split v0.9.2: authenticated members, one-time invites, and an append-only audit trail.
from sqlalchemy import JSON, Text


class SplitInvite(Base):
    __tablename__ = "split_invites"
    id: Mapped[int] = mapped_column(primary_key=True)
    group_id: Mapped[int] = mapped_column(ForeignKey("split_groups.id", ondelete="CASCADE"), index=True, nullable=False)
    target_member_id: Mapped[int] = mapped_column(ForeignKey("split_members.id", ondelete="CASCADE"), nullable=False)
    token_hash: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)
    created_by_user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    claimed_by_user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    claimed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class SplitActivity(Base):
    __tablename__ = "split_activity"
    id: Mapped[int] = mapped_column(primary_key=True)
    group_id: Mapped[int] = mapped_column(ForeignKey("split_groups.id", ondelete="CASCADE"), index=True, nullable=False)
    expense_id: Mapped[int | None] = mapped_column(nullable=True)
    actor_user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    actor_name: Mapped[str] = mapped_column(String(80), nullable=False)
    action: Mapped[str] = mapped_column(String(30), nullable=False)
    summary: Mapped[str] = mapped_column(String(300), nullable=False)
    before: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    after: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    occurred_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)


class SplitNotificationCursor(Base):
    """Per-account dismissal watermark; never deletes the shared audit trail."""
    __tablename__ = "split_notification_cursors"
    id: Mapped[int] = mapped_column(primary_key=True)
    group_id: Mapped[int] = mapped_column(ForeignKey("split_groups.id", ondelete="CASCADE"), index=True, nullable=False)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    cleared_through_activity_id: Mapped[int] = mapped_column(default=0, nullable=False)
    __table_args__ = (UniqueConstraint("group_id", "user_id", name="uq_split_notification_cursor_account"),)
