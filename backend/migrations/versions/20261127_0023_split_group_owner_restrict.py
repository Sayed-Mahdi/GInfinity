"""Shared Split groups no longer disappear when their owner's user row is deleted (INT-06).

split_groups.user_id was ON DELETE CASCADE, so deleting the owner erased every member's
expenses, repayments and chat. It is now RESTRICT: account deletion (backend/account_privacy.py)
first hands the group to another member, or deletes it only when nobody else uses it.

Revision ID: 20261127_0023
Revises: 20261127_0022
"""
from alembic import op
import sqlalchemy as sa

revision = "20261127_0023"
down_revision = "20261127_0022"
branch_labels = None
depends_on = None


def _owner_fk(bind):
    for fk in sa.inspect(bind).get_foreign_keys("split_groups"):
        if fk["referred_table"] == "users" and fk["constrained_columns"] == ["user_id"]:
            return fk
    return None


def upgrade():
    bind = op.get_bind()
    fk = _owner_fk(bind)
    if fk is None or (fk.get("options") or {}).get("ondelete", "").upper() == "RESTRICT":
        return
    with op.batch_alter_table("split_groups") as batch:
        batch.drop_constraint(fk["name"], type_="foreignkey")
        batch.create_foreign_key("split_groups_user_id_fkey", "users", ["user_id"], ["id"], ondelete="RESTRICT")


def downgrade():
    with op.batch_alter_table("split_groups") as batch:
        batch.drop_constraint("split_groups_user_id_fkey", type_="foreignkey")
        batch.create_foreign_key("split_groups_user_id_fkey", "users", ["user_id"], ["id"], ondelete="CASCADE")
