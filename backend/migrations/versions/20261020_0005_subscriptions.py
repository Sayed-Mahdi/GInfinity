"""Store owner-isolated subscription review decisions, no bank credentials.

Revision ID: 20261020_0005
Revises: 20261020_0004
"""
from alembic import op
import sqlalchemy as sa

revision = '20261020_0005'
down_revision = '20261020_0004'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        'subscription_decisions',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('merchant_key', sa.String(length=64), nullable=False),
        sa.Column('decision', sa.String(length=12), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.UniqueConstraint('user_id', 'merchant_key', name='uq_subscription_decision_user_merchant'),
        sa.CheckConstraint("decision IN ('confirmed', 'ignored')", name='subscription_decision_valid'),
    )
    op.create_index('ix_subscription_decisions_user_id', 'subscription_decisions', ['user_id'])


def downgrade():
    op.drop_index('ix_subscription_decisions_user_id', table_name='subscription_decisions')
    op.drop_table('subscription_decisions')
