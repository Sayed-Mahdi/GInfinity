"""Workspace suspension table read by backend.control_ops_security on every request.

Earlier databases may already have this table if it was created by hand, so the
upgrade only creates it when it is missing.

Revision ID: 20261126_0020
Revises: 20261023_0019
"""
from alembic import op
import sqlalchemy as sa

revision = "20261126_0020"
down_revision = "20261023_0019"
branch_labels = None
depends_on = None


def upgrade():
    if sa.inspect(op.get_bind()).has_table("control_user_access"):
        return
    op.create_table("control_user_access",
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("suspended", sa.Boolean, nullable=False, server_default=sa.false()),
        sa.Column("reason", sa.Text),
        sa.Column("updated_by", sa.Integer, sa.ForeignKey("users.id", ondelete="SET NULL")),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False))


def downgrade():
    raise RuntimeError("Suspension state must be preserved. Restore a verified database backup instead.")
