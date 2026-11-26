"""User-specific budget account selections and warning threshold.

Revision ID: 20261022_0017
Revises: 20261022_0016
"""
from alembic import op
import sqlalchemy as sa

revision = '20261022_0017'
down_revision = '20261022_0016'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table('planning_budget_preferences',
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='CASCADE'), primary_key=True),
        sa.Column('selection_mode', sa.String(12), nullable=False, server_default='all'),
        sa.Column('selected_account_ids', sa.JSON(), nullable=False),
        sa.Column('include_unassigned', sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column('warning_threshold', sa.Integer(), nullable=False, server_default='80'),
        sa.CheckConstraint("selection_mode IN ('all','selected')", name='ck_planning_pref_mode'),
        sa.CheckConstraint('warning_threshold IN (70,80,90)', name='ck_planning_pref_warning'),
    )


def downgrade():
    op.drop_table('planning_budget_preferences')
