"""G Split groups, participant shares and repayments.

Revision ID: 20261020_0008
Revises: 20261020_0007
"""
from alembic import op
import sqlalchemy as sa

revision = "20261020_0008"
down_revision = "20261020_0007"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table("split_groups",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("name", sa.String(100), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_split_groups_user_id", "split_groups", ["user_id"])
    op.create_table("split_members",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("group_id", sa.Integer(), sa.ForeignKey("split_groups.id", ondelete="CASCADE"), nullable=False),
        sa.Column("name", sa.String(80), nullable=False),
        sa.Column("is_self", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.UniqueConstraint("group_id", "name", name="uq_split_group_member_name"),
    )
    op.create_index("ix_split_members_group_id", "split_members", ["group_id"])
    op.create_table("split_expenses",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("group_id", sa.Integer(), sa.ForeignKey("split_groups.id", ondelete="CASCADE"), nullable=False),
        sa.Column("paid_by_id", sa.Integer(), sa.ForeignKey("split_members.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("receipt_id", sa.Integer(), sa.ForeignKey("smart_receipts.id", ondelete="SET NULL"), nullable=True),
        sa.Column("title", sa.String(160), nullable=False),
        sa.Column("amount", sa.Numeric(18, 2), nullable=False),
        sa.Column("spent_on", sa.Date(), nullable=False),
        sa.Column("split_method", sa.String(12), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("amount > 0", name="ck_split_expense_amount_positive"),
        sa.CheckConstraint("split_method IN ('equal','custom','percentage')", name="ck_split_expense_method"),
    )
    op.create_index("ix_split_expenses_group_id", "split_expenses", ["group_id"])
    op.create_table("split_shares",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("expense_id", sa.Integer(), sa.ForeignKey("split_expenses.id", ondelete="CASCADE"), nullable=False),
        sa.Column("member_id", sa.Integer(), sa.ForeignKey("split_members.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("amount", sa.Numeric(18, 2), nullable=False),
        sa.UniqueConstraint("expense_id", "member_id", name="uq_split_expense_member"),
        sa.CheckConstraint("amount >= 0", name="ck_split_share_amount_nonnegative"),
    )
    op.create_index("ix_split_shares_expense_id", "split_shares", ["expense_id"])
    op.create_table("split_settlements",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("group_id", sa.Integer(), sa.ForeignKey("split_groups.id", ondelete="CASCADE"), nullable=False),
        sa.Column("from_member_id", sa.Integer(), sa.ForeignKey("split_members.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("to_member_id", sa.Integer(), sa.ForeignKey("split_members.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("amount", sa.Numeric(18, 2), nullable=False),
        sa.Column("settled_on", sa.Date(), nullable=False),
        sa.Column("note", sa.String(200), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("amount > 0", name="ck_split_settlement_amount_positive"),
        sa.CheckConstraint("from_member_id <> to_member_id", name="ck_split_settlement_distinct"),
    )
    op.create_index("ix_split_settlements_group_id", "split_settlements", ["group_id"])


def downgrade():
    op.drop_index("ix_split_settlements_group_id", table_name="split_settlements")
    op.drop_table("split_settlements")
    op.drop_index("ix_split_shares_expense_id", table_name="split_shares")
    op.drop_table("split_shares")
    op.drop_index("ix_split_expenses_group_id", table_name="split_expenses")
    op.drop_table("split_expenses")
    op.drop_index("ix_split_members_group_id", table_name="split_members")
    op.drop_table("split_members")
    op.drop_index("ix_split_groups_user_id", table_name="split_groups")
    op.drop_table("split_groups")
