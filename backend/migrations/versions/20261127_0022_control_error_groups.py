"""Grouped backend errors for the developer console (ADM-03).

One row per distinct error (type + code location). Messages are scrubbed of SQL parameters,
emails and long numbers before storage; stacks hold file/line/function only, never values.

Revision ID: 20261127_0022
Revises: 20261126_0021
"""
from alembic import op
import sqlalchemy as sa

revision = "20261127_0022"
down_revision = "20261126_0021"
branch_labels = None
depends_on = None


def upgrade():
    if sa.inspect(op.get_bind()).has_table("control_error_groups"):
        return
    op.create_table("control_error_groups",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("fingerprint", sa.String(64), nullable=False, unique=True),
        sa.Column("error_type", sa.Text, nullable=False),
        sa.Column("message", sa.Text, nullable=False),
        sa.Column("route_group", sa.Text, nullable=False),
        sa.Column("method", sa.Text, nullable=False),
        sa.Column("stack", sa.Text, nullable=False),
        sa.Column("occurrences", sa.BigInteger, nullable=False, server_default="1"),
        sa.Column("first_seen", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("last_seen", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("resolved_at", sa.DateTime(timezone=True)),
        sa.Column("resolved_by", sa.Integer, sa.ForeignKey("users.id", ondelete="SET NULL")))
    op.create_index("ix_control_error_groups_last_seen", "control_error_groups", ["last_seen"])


def downgrade():
    op.drop_index("ix_control_error_groups_last_seen", table_name="control_error_groups")
    op.drop_table("control_error_groups")
