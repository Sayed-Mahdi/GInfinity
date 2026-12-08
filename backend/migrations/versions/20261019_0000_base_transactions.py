"""Base v0.1 transactions table, so a fresh database can be built with `alembic upgrade head`.

StalkMoney's first ledger table predates Alembic, and 20261020_0001 alters it
without creating it. Existing databases already have the table (and are past this
revision, so Alembic never runs it there); the table is only created when missing.
Later revisions add account_id (0001) and user_id (0002).

Revision ID: 20261019_0000
Revises:
"""
from alembic import op
import sqlalchemy as sa

revision = "20261019_0000"
down_revision = None
branch_labels = None
depends_on = None


def upgrade():
    if sa.inspect(op.get_bind()).has_table("transactions"):
        return
    op.create_table(
        "transactions",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("kind", sa.String(10), nullable=False),
        sa.Column("amount", sa.Numeric(18, 2), nullable=False),
        sa.Column("category", sa.String(100), nullable=False),
        sa.Column("description", sa.String(500)),
        sa.Column("transaction_date", sa.Date(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("kind IN ('income', 'expense')", name="transactions_kind_check"),
        sa.CheckConstraint("amount > 0", name="transactions_amount_check"),
    )


def downgrade():
    raise RuntimeError("The base ledger table is never dropped automatically. Restore a verified database backup instead.")
