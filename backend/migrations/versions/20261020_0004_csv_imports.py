"""Persist transaction import fingerprints without saving raw bank statements.

Revision ID: 20261020_0004
Revises: 20261020_0003
"""
from alembic import op
import sqlalchemy as sa

revision = '20261020_0004'
down_revision = '20261020_0003'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table('import_receipts',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('account_id', sa.Integer(), sa.ForeignKey('accounts.id', ondelete='CASCADE'), nullable=False),
        sa.Column('transaction_id', sa.Integer(), sa.ForeignKey('transactions.id', ondelete='CASCADE'), nullable=False),
        sa.Column('fingerprint', sa.String(64), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.UniqueConstraint('user_id', 'account_id', 'fingerprint', name='uq_import_receipt_owner_account_fingerprint'),
        sa.UniqueConstraint('transaction_id', name='uq_import_receipt_transaction_id'),
        sa.ForeignKeyConstraint(['account_id', 'user_id'], ['accounts.id', 'accounts.user_id'], name='fk_import_receipt_owner'),
    )
    op.create_index('ix_import_receipts_user_id', 'import_receipts', ['user_id'])


def downgrade():
    op.drop_index('ix_import_receipts_user_id', table_name='import_receipts')
    op.drop_table('import_receipts')
