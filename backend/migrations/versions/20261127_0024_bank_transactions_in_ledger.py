"""Linked-bank transactions in the ledger, refunds, per-account "count in totals".

* transactions: source (manual/import/receipt/bank), plaid_transaction_id (match to a bank
  transaction), plaid_account_id (bank-created rows; removed with their account), kind 'refund'.
* plaid_items.environment, plaid_accounts.include_in_totals, plaid_transactions detailed/user
  category and hidden.
Existing imported transactions are marked source='import'.

Revision ID: 20261127_0024
Revises: 20261127_0023
"""
from alembic import op
import sqlalchemy as sa

revision = "20261127_0024"
down_revision = "20261127_0023"
branch_labels = None
depends_on = None


def _drop_kind_check(bind):
    for check in sa.inspect(bind).get_check_constraints("transactions"):
        if "kind" in (check.get("sqltext") or "") and check.get("name"):
            op.drop_constraint(check["name"], "transactions", type_="check")


def upgrade():
    bind = op.get_bind()
    op.add_column("transactions", sa.Column("source", sa.String(10), nullable=False, server_default="manual"))
    op.add_column("transactions", sa.Column("plaid_transaction_id", sa.Integer,
                  sa.ForeignKey("plaid_transactions.id", ondelete="SET NULL"), nullable=True))
    op.add_column("transactions", sa.Column("plaid_account_id", sa.Integer,
                  sa.ForeignKey("plaid_accounts.id", ondelete="CASCADE"), nullable=True))
    op.create_unique_constraint("uq_transactions_plaid_transaction_id", "transactions", ["plaid_transaction_id"])
    op.create_index("ix_transactions_plaid_account_id", "transactions", ["plaid_account_id"])
    _drop_kind_check(bind)
    op.create_check_constraint("transactions_kind_check", "transactions", "kind IN ('income', 'expense', 'refund')")
    op.create_check_constraint("transactions_source_check", "transactions", "source IN ('manual', 'import', 'receipt', 'bank')")
    op.execute("UPDATE transactions SET source = 'import' WHERE id IN (SELECT transaction_id FROM import_receipts WHERE transaction_id IS NOT NULL)")

    op.add_column("plaid_items", sa.Column("environment", sa.String(12), nullable=False, server_default="sandbox"))
    op.add_column("plaid_accounts", sa.Column("include_in_totals", sa.Boolean, nullable=False, server_default=sa.false()))
    op.add_column("plaid_transactions", sa.Column("detailed_category", sa.String(120), nullable=True))
    op.add_column("plaid_transactions", sa.Column("user_category", sa.String(100), nullable=True))
    op.add_column("plaid_transactions", sa.Column("hidden", sa.Boolean, nullable=False, server_default=sa.false()))


def downgrade():
    op.execute("DELETE FROM transactions WHERE source = 'bank' OR kind = 'refund'")
    op.drop_constraint("transactions_source_check", "transactions", type_="check")
    op.drop_constraint("transactions_kind_check", "transactions", type_="check")
    op.create_check_constraint("transactions_kind_check", "transactions", "kind IN ('income', 'expense')")
    op.drop_index("ix_transactions_plaid_account_id", table_name="transactions")
    op.drop_constraint("uq_transactions_plaid_transaction_id", "transactions", type_="unique")
    for column in ("plaid_account_id", "plaid_transaction_id", "source"):
        op.drop_column("transactions", column)
    op.drop_column("plaid_items", "environment")
    op.drop_column("plaid_accounts", "include_in_totals")
    for column in ("hidden", "user_category", "detailed_category"):
        op.drop_column("plaid_transactions", column)
