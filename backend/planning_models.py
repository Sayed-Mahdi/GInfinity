"""Personal planning tools. Explicitly separate from bank accounts and posted transactions."""
from datetime import date, datetime, timezone
from decimal import Decimal
from sqlalchemy import Boolean, CheckConstraint, Date, DateTime, ForeignKey, Integer, JSON, Numeric, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column
from backend.models import Base


def now():
    return datetime.now(timezone.utc)


class Budget(Base):
    __tablename__ = 'planning_budgets'
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), nullable=False, index=True)
    month: Mapped[str] = mapped_column(String(7), nullable=False)
    category: Mapped[str] = mapped_column(String(100), nullable=False)
    category_key: Mapped[str] = mapped_column(String(100), nullable=False)
    limit_amount: Mapped[Decimal] = mapped_column(Numeric(18,2), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=now)
    __table_args__ = (UniqueConstraint('user_id','month','category_key',name='uq_planning_budget_category_month'),
                      CheckConstraint('limit_amount > 0',name='ck_planning_budget_positive'))


class BudgetPreference(Base):
    """Per-user optional budget scope; default (no row) maintains legacy all-spending behavior."""
    __tablename__ = 'planning_budget_preferences'
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), primary_key=True)
    selection_mode: Mapped[str] = mapped_column(String(12), nullable=False, default='all')
    selected_account_ids: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    include_unassigned: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    warning_threshold: Mapped[int] = mapped_column(Integer, nullable=False, default=80)
    __table_args__ = (
        CheckConstraint("selection_mode IN ('all','selected')", name='ck_planning_pref_mode'),
        CheckConstraint('warning_threshold IN (70,80,90)', name='ck_planning_pref_warning'),
    )


class SavingsGoal(Base):
    __tablename__ = 'planning_goals'
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(120), nullable=False)
    target_amount: Mapped[Decimal] = mapped_column(Numeric(18,2), nullable=False)
    target_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    note: Mapped[str | None] = mapped_column(String(350), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=now)
    __table_args__ = (CheckConstraint('target_amount > 0',name='ck_planning_goal_positive'),)


class GoalEntry(Base):
    __tablename__ = 'planning_goal_entries'
    id: Mapped[int] = mapped_column(primary_key=True)
    goal_id: Mapped[int] = mapped_column(ForeignKey('planning_goals.id', ondelete='CASCADE'),nullable=False,index=True)
    kind: Mapped[str] = mapped_column(String(12), nullable=False)
    amount: Mapped[Decimal] = mapped_column(Numeric(18,2),nullable=False)
    entry_date: Mapped[date] = mapped_column(Date,nullable=False)
    note: Mapped[str | None] = mapped_column(String(250),nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True),nullable=False,default=now)
    __table_args__ = (CheckConstraint("kind IN ('deposit','withdrawal')",name='ck_planning_goal_entry_kind'),
                      CheckConstraint('amount > 0',name='ck_planning_goal_entry_positive'))


class InvestmentAsset(Base):
    __tablename__ = 'planning_investment_assets'
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'),nullable=False,index=True)
    symbol: Mapped[str] = mapped_column(String(24),nullable=False)
    name: Mapped[str] = mapped_column(String(120),nullable=False)
    asset_type: Mapped[str] = mapped_column(String(12),nullable=False)
    marked_price: Mapped[Decimal | None] = mapped_column(Numeric(22,8),nullable=True)
    marked_on: Mapped[date | None] = mapped_column(Date,nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True),nullable=False,default=now)
    __table_args__ = (UniqueConstraint('user_id','symbol',name='uq_planning_investment_symbol'),
                      CheckConstraint("asset_type IN ('stock','etf','crypto','fund','other')",name='ck_planning_investment_type'),
                      CheckConstraint('marked_price IS NULL OR marked_price > 0',name='ck_planning_marked_price'))


class InvestmentTrade(Base):
    __tablename__ = 'planning_investment_trades'
    id: Mapped[int] = mapped_column(primary_key=True)
    asset_id: Mapped[int] = mapped_column(ForeignKey('planning_investment_assets.id',ondelete='CASCADE'),nullable=False,index=True)
    side: Mapped[str] = mapped_column(String(4),nullable=False)
    quantity: Mapped[Decimal] = mapped_column(Numeric(22,8),nullable=False)
    unit_price: Mapped[Decimal] = mapped_column(Numeric(22,8),nullable=False)
    fee: Mapped[Decimal] = mapped_column(Numeric(18,2),nullable=False,default=Decimal('0.00'))
    traded_on: Mapped[date] = mapped_column(Date,nullable=False)
    note: Mapped[str | None] = mapped_column(String(250),nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True),nullable=False,default=now)
    __table_args__ = (CheckConstraint("side IN ('buy','sell')",name='ck_planning_trade_side'),
                      CheckConstraint('quantity > 0',name='ck_planning_trade_qty'),
                      CheckConstraint('unit_price > 0',name='ck_planning_trade_price'),
                      CheckConstraint('fee >= 0',name='ck_planning_trade_fee'))
