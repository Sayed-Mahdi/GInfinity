"""Manual subscriptions independent of transaction ledger.
Revision ID: 20261022_0015
Revises: 20261021_0014
"""
from alembic import op
import sqlalchemy as sa
revision = '20261022_0015'
down_revision = '20261021_0014'
branch_labels = None
depends_on = None

def upgrade():
    op.create_table('manual_subscriptions',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('name', sa.String(120), nullable=False),
        sa.Column('amount', sa.Numeric(18,2), nullable=False),
        sa.Column('frequency', sa.String(12), nullable=False),
        sa.Column('next_due', sa.Date(), nullable=True),
        sa.Column('status', sa.String(12), nullable=False),
        sa.Column('notes', sa.String(500), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint('amount > 0', name='ck_manual_sub_amount'),
        sa.CheckConstraint("frequency IN ('weekly','monthly','quarterly','yearly')", name='ck_manual_sub_frequency'),
        sa.CheckConstraint("status IN ('active','paused','cancelled')", name='ck_manual_sub_status'))
    op.create_index('ix_manual_subscriptions_user_id','manual_subscriptions',['user_id'])

def downgrade():
    op.drop_index('ix_manual_subscriptions_user_id', table_name='manual_subscriptions')
    op.drop_table('manual_subscriptions')
