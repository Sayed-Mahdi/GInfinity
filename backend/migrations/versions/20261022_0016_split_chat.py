"""G Split Collaboration: private group messages and per-user read positions.

Revision ID: 20261022_0016
Revises: 20261022_0015
"""
from alembic import op
import sqlalchemy as sa

revision = '20261022_0016'
down_revision = '20261022_0015'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table('split_chat_messages',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('group_id', sa.Integer(), sa.ForeignKey('split_groups.id', ondelete='CASCADE'), nullable=False),
        sa.Column('sender_user_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('sender_name', sa.String(80), nullable=False),
        sa.Column('body', sa.String(1500), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False))
    op.create_index('ix_split_chat_messages_group_id', 'split_chat_messages', ['group_id'])
    op.create_table('split_chat_cursors',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('group_id', sa.Integer(), sa.ForeignKey('split_groups.id', ondelete='CASCADE'), nullable=False),
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('last_read_message_id', sa.Integer(), nullable=False, server_default='0'),
        sa.UniqueConstraint('group_id', 'user_id', name='uq_split_chat_cursor_user_group'))
    op.create_index('ix_split_chat_cursors_group_id', 'split_chat_cursors', ['group_id'])
    op.create_index('ix_split_chat_cursors_user_id', 'split_chat_cursors', ['user_id'])


def downgrade():
    op.drop_index('ix_split_chat_cursors_user_id', table_name='split_chat_cursors')
    op.drop_index('ix_split_chat_cursors_group_id', table_name='split_chat_cursors')
    op.drop_table('split_chat_cursors')
    op.drop_index('ix_split_chat_messages_group_id', table_name='split_chat_messages')
    op.drop_table('split_chat_messages')
