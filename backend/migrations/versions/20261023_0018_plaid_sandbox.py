"""Sandbox Plaid Item, account, transaction, and ephemeral Link-session storage.

Revision ID: 20261023_0018
Revises: 20261022_0017
"""
from alembic import op
import sqlalchemy as sa

revision = "20261023_0018"
down_revision = "20261022_0017"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table("plaid_items",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("plaid_item_id", sa.String(255), unique=True, nullable=False),
        sa.Column("access_token_encrypted", sa.Text, nullable=False),
        sa.Column("institution_name", sa.String(140), nullable=False),
        sa.Column("institution_id", sa.String(100)),
        sa.Column("cursor", sa.Text),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("last_checked_at", sa.DateTime(timezone=True)),
        sa.Column("last_transactions_sync_at", sa.DateTime(timezone=True)))
    op.create_index("ix_plaid_items_user_id", "plaid_items", ["user_id"])
    op.create_table("plaid_accounts",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("item_id", sa.Integer, sa.ForeignKey("plaid_items.id", ondelete="CASCADE"), nullable=False),
        sa.Column("plaid_account_id", sa.String(255), unique=True, nullable=False),
        sa.Column("name", sa.String(150), nullable=False),
        sa.Column("mask", sa.String(8)),
        sa.Column("account_type", sa.String(30), nullable=False),
        sa.Column("subtype", sa.String(50)),
        sa.Column("currency", sa.String(3), nullable=False),
        sa.Column("current_balance", sa.Numeric(18, 2)),
        sa.Column("available_balance", sa.Numeric(18, 2)),
        sa.Column("checked_at", sa.DateTime(timezone=True)))
    op.create_index("ix_plaid_accounts_item_id", "plaid_accounts", ["item_id"])
    op.create_table("plaid_transactions",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("item_id", sa.Integer, sa.ForeignKey("plaid_items.id", ondelete="CASCADE"), nullable=False),
        sa.Column("plaid_transaction_id", sa.String(255), unique=True, nullable=False),
        sa.Column("plaid_account_id", sa.String(255), nullable=False),
        sa.Column("name", sa.String(500), nullable=False),
        sa.Column("merchant_name", sa.String(255)),
        sa.Column("amount", sa.Numeric(18, 2), nullable=False),
        sa.Column("posted_on", sa.Date, nullable=False),
        sa.Column("pending", sa.Boolean, nullable=False, server_default=sa.false()),
        sa.Column("category", sa.String(100)))
    op.create_index("ix_plaid_transactions_item_id", "plaid_transactions", ["item_id"])
    op.create_table("plaid_link_sessions",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("nonce_hash", sa.String(64), nullable=False, unique=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("consumed", sa.Boolean, nullable=False, server_default=sa.false()))
    op.create_index("ix_plaid_link_sessions_user_id", "plaid_link_sessions", ["user_id"])


def downgrade():
    op.drop_table("plaid_link_sessions")
    op.drop_table("plaid_transactions")
    op.drop_table("plaid_accounts")
    op.drop_table("plaid_items")
