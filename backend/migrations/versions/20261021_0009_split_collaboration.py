"""G Split collaboration, edit history and single-use invitations.

Revision ID: 20261021_0009
Revises: 20261020_0008
"""
from alembic import op
import sqlalchemy as sa

revision = "20261021_0009"
down_revision = "20261020_0008"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('split_members', sa.Column('user_id', sa.Integer(), nullable=True))
    op.create_foreign_key('fk_split_members_user', 'split_members', 'users', ['user_id'], ['id'], ondelete='SET NULL')
    op.create_unique_constraint('uq_split_group_member_account', 'split_members', ['group_id','user_id'])
    # Existing groups' self-labeled member belongs to the group creator.
    op.execute("UPDATE split_members SET user_id = (SELECT user_id FROM split_groups WHERE split_groups.id = split_members.group_id) WHERE is_self = true")
    op.add_column('split_expenses', sa.Column('revision', sa.Integer(), server_default='1', nullable=False))
    op.add_column('split_expenses', sa.Column('edited_at', sa.DateTime(timezone=True), nullable=True))
    op.add_column('split_expenses', sa.Column('edited_by_user_id', sa.Integer(), nullable=True))
    op.create_foreign_key('fk_split_expense_editor', 'split_expenses', 'users', ['edited_by_user_id'], ['id'], ondelete='SET NULL')
    op.create_table('split_invites',
        sa.Column('id',sa.Integer(),primary_key=True),
        sa.Column('group_id',sa.Integer(),sa.ForeignKey('split_groups.id',ondelete='CASCADE'),nullable=False),
        sa.Column('target_member_id',sa.Integer(),sa.ForeignKey('split_members.id',ondelete='CASCADE'),nullable=False),
        sa.Column('token_hash',sa.String(64),nullable=False,unique=True),
        sa.Column('created_by_user_id',sa.Integer(),sa.ForeignKey('users.id',ondelete='SET NULL'),nullable=True),
        sa.Column('created_at',sa.DateTime(timezone=True),nullable=False),
        sa.Column('expires_at',sa.DateTime(timezone=True),nullable=False),
        sa.Column('claimed_by_user_id',sa.Integer(),sa.ForeignKey('users.id',ondelete='SET NULL'),nullable=True),
        sa.Column('claimed_at',sa.DateTime(timezone=True),nullable=True))
    op.create_index('ix_split_invites_group_id','split_invites',['group_id'])
    op.create_table('split_activity',
        sa.Column('id',sa.Integer(),primary_key=True),
        sa.Column('group_id',sa.Integer(),sa.ForeignKey('split_groups.id',ondelete='CASCADE'),nullable=False),
        sa.Column('expense_id',sa.Integer(),nullable=True),
        sa.Column('actor_user_id',sa.Integer(),sa.ForeignKey('users.id',ondelete='SET NULL'),nullable=True),
        sa.Column('actor_name',sa.String(80),nullable=False),
        sa.Column('action',sa.String(30),nullable=False),
        sa.Column('summary',sa.String(300),nullable=False),
        sa.Column('before',sa.JSON(),nullable=True),
        sa.Column('after',sa.JSON(),nullable=True),
        sa.Column('occurred_at',sa.DateTime(timezone=True),nullable=False))
    op.create_index('ix_split_activity_group_id','split_activity',['group_id'])


def downgrade():
    op.drop_index('ix_split_activity_group_id',table_name='split_activity')
    op.drop_table('split_activity')
    op.drop_index('ix_split_invites_group_id',table_name='split_invites')
    op.drop_table('split_invites')
    op.drop_constraint('fk_split_expense_editor','split_expenses',type_='foreignkey')
    op.drop_column('split_expenses','edited_by_user_id')
    op.drop_column('split_expenses','edited_at')
    op.drop_column('split_expenses','revision')
    op.drop_constraint('uq_split_group_member_account','split_members',type_='unique')
    op.drop_constraint('fk_split_members_user','split_members',type_='foreignkey')
    op.drop_column('split_members','user_id')
