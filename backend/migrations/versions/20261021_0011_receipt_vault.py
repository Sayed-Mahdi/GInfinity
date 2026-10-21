"""Receipt Vault metadata and private document storage, v0.9.4.

Revision ID: 20261021_0011
Revises: 20261021_0010
"""
from alembic import op
import sqlalchemy as sa

revision = '20261021_0011'
down_revision = '20261021_0010'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        'vault_receipt_metadata',
        sa.Column('receipt_id', sa.Integer(), sa.ForeignKey('smart_receipts.id', ondelete='CASCADE'), primary_key=True),
        sa.Column('folder', sa.String(60), nullable=False, server_default='Unfiled'),
        sa.Column('tags', sa.JSON(), nullable=False),
        sa.Column('favorite', sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
    )
    op.create_table(
        'vault_documents',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('sha256', sa.String(64), nullable=False),
        sa.Column('filename', sa.String(140), nullable=False),
        sa.Column('title', sa.String(140), nullable=False),
        sa.Column('folder', sa.String(60), nullable=False, server_default='Unfiled'),
        sa.Column('tags', sa.JSON(), nullable=False),
        sa.Column('favorite', sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column('note', sa.String(500), nullable=True),
        sa.Column('mime', sa.String(32), nullable=False),
        sa.Column('file_content', sa.LargeBinary(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint('user_id', 'sha256', name='uq_vault_document_owner_hash'),
    )
    op.create_index('ix_vault_documents_user_id', 'vault_documents', ['user_id'])


def downgrade():
    op.drop_index('ix_vault_documents_user_id', table_name='vault_documents')
    op.drop_table('vault_documents')
    op.drop_table('vault_receipt_metadata')
