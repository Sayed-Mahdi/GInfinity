"""Add local USD accounts, transaction assignment and transfers.

Revision ID: 20261020_0001
Revises: 20261019_0000
"""
from alembic import op
import sqlalchemy as sa

revision = "20261020_0001"
down_revision = "20261019_0000"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "accounts",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("name", sa.String(100), nullable=False),
        sa.Column("account_type", sa.String(20), nullable=False),
        sa.Column("currency", sa.String(3), nullable=False),
        sa.Column("opening_balance", sa.Numeric(18, 2), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("account_type IN ('checking', 'savings', 'cash')", name="accounts_type_check"),
        sa.CheckConstraint("currency = 'USD'", name="accounts_currency_usd_check"),
    )
    op.add_column("transactions", sa.Column("account_id", sa.Integer(), nullable=True))
    op.create_foreign_key("fk_transactions_account_id", "transactions", "accounts", ["account_id"], ["id"], ondelete="SET NULL")
    op.create_index("ix_transactions_account_id", "transactions", ["account_id"])
    op.create_table(
        "account_transfers",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("source_account_id", sa.Integer(), sa.ForeignKey("accounts.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("destination_account_id", sa.Integer(), sa.ForeignKey("accounts.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("amount", sa.Numeric(18, 2), nullable=False),
        sa.Column("transfer_date", sa.Date(), nullable=False),
        sa.Column("description", sa.String(500), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("amount > 0", name="account_transfers_amount_check"),
        sa.CheckConstraint("source_account_id <> destination_account_id", name="account_transfers_distinct_check"),
    )
    op.create_index("ix_account_transfers_source", "account_transfers", ["source_account_id"])
    op.create_index("ix_account_transfers_destination", "account_transfers", ["destination_account_id"])


def downgrade():
    op.drop_index("ix_account_transfers_destination", table_name="account_transfers")
    op.drop_index("ix_account_transfers_source", table_name="account_transfers")
    op.drop_table("account_transfers")
    op.drop_index("ix_transactions_account_id", table_name="transactions")
    op.drop_constraint("fk_transactions_account_id", "transactions", type_="foreignkey")
    op.drop_column("transactions", "account_id")
    op.drop_table("accounts")
