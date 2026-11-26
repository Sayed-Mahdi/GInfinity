"""Manual-account archive flag, without discarding existing history.

Revision ID: 20261023_0019
Revises: 20261023_0018
"""
from alembic import op
import sqlalchemy as sa

revision = "20261023_0019"
down_revision = "20261023_0018"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("accounts", sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True))
    op.create_index("ix_accounts_user_archived", "accounts", ["user_id", "archived_at"])


def downgrade():
    raise RuntimeError("Archive state must be preserved. Restore a verified database backup instead.")
