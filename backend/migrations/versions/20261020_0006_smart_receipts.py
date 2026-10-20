"""Receipt facts without storing raw images or duplicating transactions.

Revision ID: 20261020_0006
Revises: 20261020_0005
"""
from alembic import op
import sqlalchemy as sa

revision = '20261020_0006'
down_revision = '20261020_0005'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        'smart_receipts',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('sha256', sa.String(length=64), nullable=False),
        sa.Column('merchant', sa.String(length=120), nullable=False),
        sa.Column('purchase_date', sa.Date(), nullable=False),
        sa.Column('total', sa.Numeric(18, 2), nullable=False),
        sa.Column('tax', sa.Numeric(18, 2), nullable=True),
        sa.Column('category', sa.String(length=100), nullable=False),
        sa.Column('note', sa.String(length=500), nullable=True),
        sa.Column('transaction_id', sa.Integer(), sa.ForeignKey('transactions.id', ondelete='SET NULL'), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.UniqueConstraint('user_id', 'sha256', name='uq_smart_receipts_owner_sha256'),
        sa.UniqueConstraint('user_id', 'transaction_id', name='uq_smart_receipts_owner_transaction'),
        sa.CheckConstraint('total > 0', name='smart_receipt_total_positive'),
        sa.CheckConstraint('tax IS NULL OR tax >= 0', name='smart_receipt_tax_nonnegative'),
    )
    op.create_index('ix_smart_receipts_user_id', 'smart_receipts', ['user_id'])
    op.create_index('ix_smart_receipts_transaction_id', 'smart_receipts', ['transaction_id'])


def downgrade():
    op.drop_index('ix_smart_receipts_transaction_id', table_name='smart_receipts')
    op.drop_index('ix_smart_receipts_user_id', table_name='smart_receipts')
    op.drop_table('smart_receipts')
