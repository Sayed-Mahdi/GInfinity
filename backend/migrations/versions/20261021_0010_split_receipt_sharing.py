"""Group-scoped receipt attachment snapshots for G Split v0.9.3."""
from alembic import op
import sqlalchemy as sa

revision = "20261021_0010"
down_revision = "20261021_0009"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("split_expenses", sa.Column("receipt_file_content", sa.LargeBinary(), nullable=True))
    op.add_column("split_expenses", sa.Column("receipt_file_mime", sa.String(32), nullable=True))
    op.add_column("split_expenses", sa.Column("receipt_filename", sa.String(140), nullable=True))
    op.add_column("split_expenses", sa.Column("receipt_uploaded_by_user_id", sa.Integer(), nullable=True))
    op.create_foreign_key("fk_split_receipt_uploader", "split_expenses", "users", ["receipt_uploaded_by_user_id"], ["id"], ondelete="SET NULL")
    op.add_column("split_expenses", sa.Column("receipt_uploaded_at", sa.DateTime(timezone=True), nullable=True))


def downgrade():
    op.drop_column("split_expenses", "receipt_uploaded_at")
    op.drop_constraint("fk_split_receipt_uploader", "split_expenses", type_="foreignkey")
    op.drop_column("split_expenses", "receipt_uploaded_by_user_id")
    op.drop_column("split_expenses", "receipt_filename")
    op.drop_column("split_expenses", "receipt_file_mime")
    op.drop_column("split_expenses", "receipt_file_content")
