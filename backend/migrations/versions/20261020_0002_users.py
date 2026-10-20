"""Add authenticated users and isolate legacy records under a locked vault.

Revision ID: 20261020_0002
Revises: 20261020_0001

POSTGRESQL ONLY. Explicit claim of legacy test data happens after signup.
"""
from alembic import op
import sqlalchemy as sa

revision = "20261020_0002"
down_revision = "20261020_0001"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "users",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("email", sa.String(320), nullable=False, unique=True),
        sa.Column("display_name", sa.String(100), nullable=False),
        sa.Column("password_hash", sa.String(255), nullable=False),
        sa.Column("is_legacy", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_table(
        "auth_sessions",
        sa.Column("token_hash", sa.String(64), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_auth_sessions_user_id", "auth_sessions", ["user_id"])
    conn = op.get_bind()
    vault_id = conn.execute(sa.text("""
        INSERT INTO users (email, display_name, password_hash, is_legacy)
        VALUES ('legacy-v01@internal.invalid', 'Unclaimed legacy test records', '!locked', TRUE)
        RETURNING id
    """)).scalar_one()

    for table in ("accounts", "transactions", "account_transfers"):
        op.add_column(table, sa.Column("user_id", sa.Integer(), nullable=True))
        conn.execute(sa.text(f'UPDATE {table} SET user_id = :uid'), {"uid": vault_id})
        op.alter_column(table, "user_id", nullable=False, existing_type=sa.Integer())
        op.create_foreign_key(f"fk_{table}_user_id", table, "users", ["user_id"], ["id"], ondelete="RESTRICT")
        op.create_index(f"ix_{table}_user_id", table, ["user_id"])

    op.create_unique_constraint("uq_accounts_id_user_id", "accounts", ["id", "user_id"])
    op.create_foreign_key("fk_transactions_account_owner", "transactions", "accounts",
                          ["account_id", "user_id"], ["id", "user_id"], deferrable=True, initially="DEFERRED")
    op.create_foreign_key("fk_transfer_source_owner", "account_transfers", "accounts",
                          ["source_account_id", "user_id"], ["id", "user_id"], deferrable=True, initially="DEFERRED")
    op.create_foreign_key("fk_transfer_destination_owner", "account_transfers", "accounts",
                          ["destination_account_id", "user_id"], ["id", "user_id"], deferrable=True, initially="DEFERRED")


def downgrade():
    # Deliberately refuse automatic rollback: ownership could be lost if multiuser
    # records were collapsed into a single-user schema. Restore from backup instead.
    raise RuntimeError("v0.4 contains multiuser records; restore a verified pre-upgrade database backup instead")
