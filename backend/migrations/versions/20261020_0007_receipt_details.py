"""Add saved receipt files and reviewed line items.

Revision ID: 20261020_0007
Revises: 20261020_0006
"""
from alembic import op
import sqlalchemy as sa

revision = "20261020_0007"
down_revision = "20261020_0006"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column(
        "smart_receipts",
        sa.Column("file_content", sa.LargeBinary(), nullable=True),
    )
    op.add_column(
        "smart_receipts",
        sa.Column("file_mime", sa.String(length=30), nullable=True),
    )
    op.add_column(
        "smart_receipts",
        sa.Column("items", sa.JSON(), nullable=True),
    )


def downgrade():
    op.drop_column("smart_receipts", "items")
    op.drop_column("smart_receipts", "file_mime")
    op.drop_column("smart_receipts", "file_content")
