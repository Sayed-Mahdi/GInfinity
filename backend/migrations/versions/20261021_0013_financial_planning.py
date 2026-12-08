"""StalkMoney v0.10.0: monthly budgets, savings goals, and manual investment records.

Revision ID: 20261021_0013
Revises: 20261021_0012
"""
from alembic import op
import sqlalchemy as sa
revision = '20261021_0013'
down_revision = '20261021_0012'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table('planning_budgets',
        sa.Column('id',sa.Integer,primary_key=True),sa.Column('user_id',sa.Integer,sa.ForeignKey('users.id',ondelete='CASCADE'),nullable=False),
        sa.Column('month',sa.String(7),nullable=False),sa.Column('category',sa.String(100),nullable=False),
        sa.Column('category_key',sa.String(100),nullable=False),sa.Column('limit_amount',sa.Numeric(18,2),nullable=False),
        sa.Column('created_at',sa.DateTime(timezone=True),nullable=False),
        sa.UniqueConstraint('user_id','month','category_key',name='uq_planning_budget_category_month'),
        sa.CheckConstraint('limit_amount > 0',name='ck_planning_budget_positive'))
    op.create_index('ix_planning_budgets_user_id','planning_budgets',['user_id'])
    op.create_table('planning_goals',
        sa.Column('id',sa.Integer,primary_key=True),sa.Column('user_id',sa.Integer,sa.ForeignKey('users.id',ondelete='CASCADE'),nullable=False),
        sa.Column('title',sa.String(120),nullable=False),sa.Column('target_amount',sa.Numeric(18,2),nullable=False),
        sa.Column('target_date',sa.Date,nullable=True),sa.Column('note',sa.String(350),nullable=True),
        sa.Column('created_at',sa.DateTime(timezone=True),nullable=False),sa.CheckConstraint('target_amount > 0',name='ck_planning_goal_positive'))
    op.create_index('ix_planning_goals_user_id','planning_goals',['user_id'])
    op.create_table('planning_goal_entries',
        sa.Column('id',sa.Integer,primary_key=True),sa.Column('goal_id',sa.Integer,sa.ForeignKey('planning_goals.id',ondelete='CASCADE'),nullable=False),
        sa.Column('kind',sa.String(12),nullable=False),sa.Column('amount',sa.Numeric(18,2),nullable=False),
        sa.Column('entry_date',sa.Date,nullable=False),sa.Column('note',sa.String(250),nullable=True),
        sa.Column('created_at',sa.DateTime(timezone=True),nullable=False),
        sa.CheckConstraint("kind IN ('deposit','withdrawal')",name='ck_planning_goal_entry_kind'),
        sa.CheckConstraint('amount > 0',name='ck_planning_goal_entry_positive'))
    op.create_index('ix_planning_goal_entries_goal_id','planning_goal_entries',['goal_id'])
    op.create_table('planning_investment_assets',
        sa.Column('id',sa.Integer,primary_key=True),sa.Column('user_id',sa.Integer,sa.ForeignKey('users.id',ondelete='CASCADE'),nullable=False),
        sa.Column('symbol',sa.String(24),nullable=False),sa.Column('name',sa.String(120),nullable=False),
        sa.Column('asset_type',sa.String(12),nullable=False),sa.Column('marked_price',sa.Numeric(22,8),nullable=True),
        sa.Column('marked_on',sa.Date,nullable=True),sa.Column('created_at',sa.DateTime(timezone=True),nullable=False),
        sa.UniqueConstraint('user_id','symbol',name='uq_planning_investment_symbol'),
        sa.CheckConstraint("asset_type IN ('stock','etf','crypto','fund','other')",name='ck_planning_investment_type'),
        sa.CheckConstraint('marked_price IS NULL OR marked_price > 0',name='ck_planning_marked_price'))
    op.create_index('ix_planning_investment_assets_user_id','planning_investment_assets',['user_id'])
    op.create_table('planning_investment_trades',
        sa.Column('id',sa.Integer,primary_key=True),sa.Column('asset_id',sa.Integer,sa.ForeignKey('planning_investment_assets.id',ondelete='CASCADE'),nullable=False),
        sa.Column('side',sa.String(4),nullable=False),sa.Column('quantity',sa.Numeric(22,8),nullable=False),
        sa.Column('unit_price',sa.Numeric(22,8),nullable=False),sa.Column('fee',sa.Numeric(18,2),nullable=False),
        sa.Column('traded_on',sa.Date,nullable=False),sa.Column('note',sa.String(250),nullable=True),
        sa.Column('created_at',sa.DateTime(timezone=True),nullable=False),
        sa.CheckConstraint("side IN ('buy','sell')",name='ck_planning_trade_side'),
        sa.CheckConstraint('quantity > 0',name='ck_planning_trade_qty'),
        sa.CheckConstraint('unit_price > 0',name='ck_planning_trade_price'),
        sa.CheckConstraint('fee >= 0',name='ck_planning_trade_fee'))
    op.create_index('ix_planning_investment_trades_asset_id','planning_investment_trades',['asset_id'])


def downgrade():
    for name, index, table in [
        ('trades','ix_planning_investment_trades_asset_id','planning_investment_trades'),
        ('assets','ix_planning_investment_assets_user_id','planning_investment_assets'),
        ('entries','ix_planning_goal_entries_goal_id','planning_goal_entries'),
        ('goals','ix_planning_goals_user_id','planning_goals'),
        ('budgets','ix_planning_budgets_user_id','planning_budgets')]:
        op.drop_index(index,table_name=table)
        op.drop_table(table)
