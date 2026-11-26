"""G Split v0.10.9: private notification clearance state.

Revision ID: 20261021_0014
Revises: 20261021_0013
"""
from alembic import op
import sqlalchemy as sa

revision = "20261021_0014"
down_revision = "20261021_0013"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table("split_notification_cursors",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("group_id", sa.Integer(), sa.ForeignKey("split_groups.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("cleared_through_activity_id", sa.Integer(), nullable=False, server_default="0"),
        sa.UniqueConstraint("group_id", "user_id", name="uq_split_notification_cursor_account"))
    op.create_index("ix_split_notification_cursors_group_id", "split_notification_cursors", ["group_id"])
    op.create_index("ix_split_notification_cursors_user_id", "split_notification_cursors", ["user_id"])
    # Existing activity remains in the audit, but isn't treated as a new alert after upgrade.
    op.execute("""
        INSERT INTO split_notification_cursors (group_id, user_id, cleared_through_activity_id)
        SELECT existing.group_id, existing.user_id,
          COALESCE((SELECT MAX(a.id) FROM split_activity AS a WHERE a.group_id = existing.group_id),0)
        FROM (
          SELECT id AS group_id, user_id FROM split_groups
          UNION
          SELECT group_id, user_id FROM split_members WHERE user_id IS NOT NULL
        ) AS existing
    """)


def downgrade():
    op.drop_index("ix_split_notification_cursors_user_id", table_name="split_notification_cursors")
    op.drop_index("ix_split_notification_cursors_group_id", table_name="split_notification_cursors")
    op.drop_table("split_notification_cursors")
