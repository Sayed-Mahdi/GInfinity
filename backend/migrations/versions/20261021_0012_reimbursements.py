"""G Suite reimbursement tracking v0.9.5.

Revision ID: 20261021_0012
Revises: 20261021_0011
"""
from alembic import op
import sqlalchemy as sa

revision = '20261021_0012'
down_revision = '20261021_0011'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table('reimbursement_claims',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('title', sa.String(160), nullable=False),
        sa.Column('counterparty', sa.String(120), nullable=False),
        sa.Column('counterparty_type', sa.String(16), nullable=False, server_default='person'),
        sa.Column('direction', sa.String(8), nullable=False, server_default='incoming'),
        sa.Column('amount', sa.Numeric(18,2), nullable=False),
        sa.Column('expense_date', sa.Date(), nullable=False),
        sa.Column('due_date', sa.Date(), nullable=True),
        sa.Column('workflow', sa.String(12), nullable=False, server_default='draft'),
        sa.Column('note', sa.String(500), nullable=True),
        sa.Column('receipt_id', sa.Integer(), sa.ForeignKey('smart_receipts.id', ondelete='SET NULL'), nullable=True),
        sa.Column('vault_document_id', sa.Integer(), sa.ForeignKey('vault_documents.id', ondelete='SET NULL'), nullable=True),
        sa.Column('split_expense_id', sa.Integer(), sa.ForeignKey('split_expenses.id', ondelete='SET NULL'), nullable=True),
        sa.Column('revision', sa.Integer(), nullable=False, server_default='1'),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint('amount > 0', name='ck_reimbursement_amount_positive'),
        sa.CheckConstraint("direction IN ('incoming','outgoing')", name='ck_reimbursement_direction'),
        sa.CheckConstraint("counterparty_type IN ('person','employer','insurance','other')", name='ck_reimbursement_party_type'),
        sa.CheckConstraint("workflow IN ('draft','submitted','approved','denied','cancelled')", name='ck_reimbursement_workflow'))
    op.create_index('ix_reimbursement_claims_user_id', 'reimbursement_claims', ['user_id'])
    op.create_table('reimbursement_payments',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('claim_id', sa.Integer(), sa.ForeignKey('reimbursement_claims.id', ondelete='CASCADE'), nullable=False),
        sa.Column('amount', sa.Numeric(18,2), nullable=False),
        sa.Column('paid_on', sa.Date(), nullable=False),
        sa.Column('note', sa.String(250), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint('amount > 0', name='ck_reimbursement_payment_positive'))
    op.create_index('ix_reimbursement_payments_claim_id','reimbursement_payments',['claim_id'])
    op.create_table('reimbursement_activity',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('claim_id', sa.Integer(), sa.ForeignKey('reimbursement_claims.id', ondelete='CASCADE'), nullable=False),
        sa.Column('action', sa.String(24), nullable=False),
        sa.Column('description', sa.String(300), nullable=False),
        sa.Column('occurred_at', sa.DateTime(timezone=True), nullable=False))
    op.create_index('ix_reimbursement_activity_claim_id','reimbursement_activity',['claim_id'])


def downgrade():
    op.drop_index('ix_reimbursement_activity_claim_id', table_name='reimbursement_activity')
    op.drop_table('reimbursement_activity')
    op.drop_index('ix_reimbursement_payments_claim_id', table_name='reimbursement_payments')
    op.drop_table('reimbursement_payments')
    op.drop_index('ix_reimbursement_claims_user_id', table_name='reimbursement_claims')
    op.drop_table('reimbursement_claims')
