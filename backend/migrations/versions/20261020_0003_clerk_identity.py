"""Store Clerk subject as an independent immutable login identity.

Revision ID: 20261020_0003
Revises: 20261020_0002

All existing financial records and local users are kept unchanged.
Local v0.4 passwords/sessions are no longer used by the HTTP API.
"""
from alembic import op
import sqlalchemy as sa

revision = '20261020_0003'
down_revision = '20261020_0002'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('users', sa.Column('clerk_user_id', sa.String(length=128), nullable=True))
    op.create_unique_constraint('uq_users_clerk_user_id', 'users', ['clerk_user_id'])


def downgrade():
    raise RuntimeError('Restore from a verified backup rather than discarding Clerk identity mappings')
