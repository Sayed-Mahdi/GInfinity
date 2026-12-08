"""StalkMoney v0.10.0 financial planning tools.

Budgets READ existing posted expenses; goals and manually recorded investments
never create/edit posted transactions, account balances, or market orders.
"""
from __future__ import annotations
from collections import defaultdict
from datetime import date
from decimal import Decimal, ROUND_HALF_UP, ROUND_UP
from typing import Literal
import re

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import Integer, column, false, func, or_, select, table
from sqlalchemy.exc import IntegrityError
from backend.auth import DB, CurrentUser
from backend.models import SPENDING_KINDS, Transaction, net_spending
from backend.planning_models import BudgetPreference, Budget, SavingsGoal, GoalEntry, InvestmentAsset, InvestmentTrade
ACCOUNT_TABLE = table('accounts', column('id', Integer), column('user_id', Integer))

router = APIRouter(prefix='/api/planning', tags=['Financial planning'])
CENT = Decimal('0.01')
ZERO = Decimal('0')


def money(value: Decimal) -> str:
    return f'{value.quantize(CENT, rounding=ROUND_HALF_UP):.2f}'


def precise(value: Decimal) -> str:
    return format(value.normalize(), 'f')


def normalize(text: str, maximum: int = 100) -> str:
    text = ' '.join(text.split())
    if not text or len(text) > maximum:
        raise HTTPException(422, 'Enter a valid name.')
    return text


def parse_month(value: str) -> tuple[date,date]:
    if not re.fullmatch(r'\d{4}-\d{2}', value):
        raise HTTPException(422, 'Month must be YYYY-MM.')
    try:
        first = date(int(value[:4]), int(value[5:]), 1)
        if first.year >= 9999:
            raise ValueError()
        end = date(first.year+1,1,1) if first.month == 12 else date(first.year,first.month+1,1)
    except ValueError:
        raise HTTPException(422, 'Month must be a valid YYYY-MM.')
    return first,end


def category_key(category: str | None) -> str:
    """Match key for budget categories: "Eating  Out " and "eating out" are the same category."""
    return ' '.join((category or '').split()).casefold()


def mine(db, cls, identifier: int, user_id: int, lock: bool = False):
    stmt = select(cls).where(cls.id == identifier, cls.user_id == user_id)
    if lock: stmt = stmt.with_for_update()
    record = db.scalar(stmt)
    if record is None:
        raise HTTPException(404, 'Record not found in your account.')
    return record


# ---------------- Budgets ----------------
class BudgetCreate(BaseModel):
    month: str
    category: str = Field(min_length=1,max_length=100)
    limit_amount: Decimal = Field(gt=0,max_digits=18,decimal_places=2)

class BudgetEdit(BaseModel):
    category: str = Field(min_length=1,max_length=100)
    limit_amount: Decimal = Field(gt=0,max_digits=18,decimal_places=2)


def budget_view(db, user_id: int, month: str):
    start, end = parse_month(month)
    budgets = list(db.scalars(select(Budget).where(Budget.user_id==user_id,Budget.month==month).order_by(Budget.category)).all())
    prefs = budget_settings_payload(db, user_id)
    filters = [Transaction.user_id==user_id, Transaction.kind.in_(SPENDING_KINDS),  # refunds reduce a category's spending
               Transaction.transaction_date>=start,Transaction.transaction_date<end]
    if prefs['selection_mode']=='selected':
        selected = prefs['selected_account_ids']
        account_filters = [Transaction.account_id.in_(selected)] if selected else []
        if prefs['include_unassigned']:
            account_filters.append(Transaction.account_id.is_(None))
        filters.append(or_(*account_filters) if account_filters else false())
    rows = db.execute(select(Transaction.category,func.sum(net_spending())).where(
        *filters
    ).group_by(Transaction.category)).all()
    by_key: dict[str, Decimal] = defaultdict(lambda: ZERO)
    labels: dict[str, str] = {}
    for category, value in rows:
        # Same normalisation as Budget.category_key: collapse whitespace, ignore case.
        key = category_key(category)
        by_key[key] += Decimal(value or 0)
        labels.setdefault(key, ' '.join((category or '').split()))
    allocated = ZERO; allocated_spent = ZERO; warnings = 0
    entries = []
    budget_keys=set()
    for item in budgets:
        allocated += item.limit_amount
        spent = by_key.get(item.category_key,ZERO)
        allocated_spent += spent
        budget_keys.add(item.category_key)
        remaining = item.limit_amount-spent
        utilization = (spent/item.limit_amount*100).quantize(Decimal('0.1'),rounding=ROUND_HALF_UP)
        status = 'over' if spent>item.limit_amount else 'warning' if spent>=item.limit_amount*Decimal(prefs['warning_threshold'])/100 else 'healthy'
        if status!='healthy': warnings+=1
        entries.append(dict(id=item.id,category=item.category,limit_amount=money(item.limit_amount),
                            spent=money(spent),remaining=money(remaining),utilization=precise(utilization),status=status))
    return dict(month=month,budgets=entries,total_allocated=money(allocated),
                budgeted_spending=money(allocated_spent),remaining=money(allocated-allocated_spent),
                total_expenses=money(sum(by_key.values(),ZERO)),
                unbudgeted_spending=money(sum((value for key,value in by_key.items() if key not in budget_keys),ZERO)),
                categories_used=[{'category':labels[key],'spent':money(val)} for key,val in sorted(by_key.items())],
                alerts=warnings,
                note='Spending uses recorded expense transactions within the selected account scope. Transfers, splits and reimbursements without posted expenses are excluded.')

class BudgetSettingsInput(BaseModel):
    selection_mode: Literal['all', 'selected'] = 'all'
    selected_account_ids: list[int] = Field(default_factory=list, max_length=250)
    include_unassigned: bool = True
    warning_threshold: Literal[70,80,90] = 80


def budget_settings_payload(db, user_id: int):
    pref = db.get(BudgetPreference, user_id)
    if pref is None:
        return {'selection_mode': 'all', 'selected_account_ids': [],
                'include_unassigned': True, 'warning_threshold': 80}
    ids = list(db.scalars(select(ACCOUNT_TABLE.c.id).where(ACCOUNT_TABLE.c.user_id==user_id)).all())
    return {'selection_mode': pref.selection_mode,
            'selected_account_ids': [i for i in pref.selected_account_ids if i in ids],
            'include_unassigned': pref.include_unassigned,
            'warning_threshold': pref.warning_threshold}


@router.get('/budgets/settings')
def get_budget_settings(db: DB, user: CurrentUser):
    return budget_settings_payload(db, user.id)


@router.put('/budgets/settings')
def update_budget_settings(data: BudgetSettingsInput, db: DB, user: CurrentUser):
    if len(data.selected_account_ids) != len(set(data.selected_account_ids)) or any(
        not isinstance(i, int) or isinstance(i, bool) or i <= 0 for i in data.selected_account_ids
    ):
        raise HTTPException(422, 'Choose valid, distinct accounts.')
    owned_ids = set(db.scalars(select(ACCOUNT_TABLE.c.id).where(ACCOUNT_TABLE.c.user_id == user.id)).all())
    if any(i not in owned_ids for i in data.selected_account_ids):
        raise HTTPException(422, 'One or more selected accounts do not belong to you.')
    record = db.get(BudgetPreference, user.id)
    if record is None:
        record = BudgetPreference(user_id=user.id)
        db.add(record)
    record.selection_mode = data.selection_mode
    record.selected_account_ids = sorted(data.selected_account_ids) if data.selection_mode == 'selected' else []
    record.include_unassigned = data.include_unassigned if data.selection_mode == 'selected' else True
    record.warning_threshold = data.warning_threshold
    db.commit()
    return budget_settings_payload(db, user.id)


@router.get('/budgets')
def list_budgets(db: DB, user: CurrentUser, month: str | None = None):
    return budget_view(db,user.id,month or date.today().strftime('%Y-%m'))

@router.post('/budgets',status_code=201)
def create_budget(data: BudgetCreate, db: DB, user: CurrentUser):
    parse_month(data.month)
    cat=normalize(data.category)
    existing = db.scalar(select(Budget.id).where(Budget.user_id==user.id,Budget.month==data.month,Budget.category_key==cat.casefold()))
    if existing: raise HTTPException(409,'A budget already exists for this category and month.')
    db.add(Budget(user_id=user.id,month=data.month,category=cat,category_key=cat.casefold(),limit_amount=data.limit_amount))
    try: db.commit()
    except IntegrityError:
        db.rollback();raise HTTPException(409,'A budget already exists for this category and month.')
    return budget_view(db,user.id,data.month)

@router.put('/budgets/{budget_id}')
def edit_budget(budget_id: int, data: BudgetEdit, db: DB, user: CurrentUser):
    record=mine(db,Budget,budget_id,user.id,lock=True)
    cat=normalize(data.category)
    record.category=cat;record.category_key=cat.casefold();record.limit_amount=data.limit_amount
    month=record.month
    try:db.commit()
    except IntegrityError:
        db.rollback();raise HTTPException(409,'A budget already exists for this category and month.')
    return budget_view(db,user.id,month)

@router.delete('/budgets/{budget_id}')
def delete_budget(budget_id: int, db: DB, user: CurrentUser):
    record=mine(db,Budget,budget_id,user.id)
    month=record.month
    db.delete(record);db.commit()
    return budget_view(db,user.id,month)


# ---------------- Savings goals ----------------
class GoalInput(BaseModel):
    title: str = Field(min_length=1,max_length=120)
    target_amount: Decimal = Field(gt=0,max_digits=18,decimal_places=2)
    target_date: date | None = None
    note: str | None = Field(default=None,max_length=350)

class GoalMovement(BaseModel):
    kind: Literal['deposit','withdrawal']
    amount: Decimal = Field(gt=0,max_digits=18,decimal_places=2)
    entry_date: date
    note: str | None = Field(default=None,max_length=250)


def goal_summary(db, goal: SavingsGoal):
    records=list(db.scalars(select(GoalEntry).where(GoalEntry.goal_id==goal.id).order_by(GoalEntry.entry_date.desc(),GoalEntry.id.desc())).all())
    saved=sum((entry.amount if entry.kind=='deposit' else -entry.amount for entry in records),ZERO)
    remaining=max(ZERO,goal.target_amount-saved)
    today=date.today()
    months_left=max(1,(goal.target_date.year-today.year)*12 +goal.target_date.month-today.month + (1 if goal.target_date.day >= today.day else 0)) if goal.target_date else None
    suggested=money((remaining/Decimal(months_left)).quantize(CENT,rounding=ROUND_UP)) if months_left else None
    return dict(id=goal.id,title=goal.title,target_amount=money(goal.target_amount),
                saved=money(saved),remaining=money(remaining),recommended_monthly=suggested,
                progress=precise(min(Decimal('100'),saved/goal.target_amount*100).quantize(Decimal('0.1'))),
                achieved=saved>=goal.target_amount,
                target_date=goal.target_date.isoformat() if goal.target_date else None,note=goal.note,
                entries=[dict(id=e.id,kind=e.kind,amount=money(e.amount),entry_date=e.entry_date.isoformat(),note=e.note) for e in records[:150]])

@router.get('/goals')
def list_goals(db: DB, user: CurrentUser):
    items=list(db.scalars(select(SavingsGoal).where(SavingsGoal.user_id==user.id).order_by(SavingsGoal.id.desc()).limit(100)).all())
    return dict(goals=[goal_summary(db,g) for g in items],
                note='Contributions are planning records, not withdrawals from or deposits to a bank account.')

@router.post('/goals',status_code=201)
def create_goal(data: GoalInput, db: DB, user: CurrentUser):
    record=SavingsGoal(user_id=user.id,title=normalize(data.title,120),target_amount=data.target_amount,
                       target_date=data.target_date,note=data.note)
    db.add(record);db.commit();db.refresh(record)
    return goal_summary(db,record)

@router.put('/goals/{goal_id}')
def edit_goal(goal_id: int,data: GoalInput,db: DB,user: CurrentUser):
    goal=mine(db,SavingsGoal,goal_id,user.id,lock=True)
    goal.title=normalize(data.title,120);goal.target_amount=data.target_amount
    goal.target_date=data.target_date;goal.note=data.note
    db.commit();return goal_summary(db,goal)

@router.post('/goals/{goal_id}/entries',status_code=201)
def record_goal_entry(goal_id: int,data: GoalMovement,db: DB,user: CurrentUser):
    goal=mine(db,SavingsGoal,goal_id,user.id,lock=True)
    # Explicit sum works in both PostgreSQL and SQLite, while holding the goal's lock.
    all_entries=list(db.scalars(select(GoalEntry).where(GoalEntry.goal_id==goal.id)).all())
    current=sum((e.amount if e.kind=='deposit' else -e.amount for e in all_entries),ZERO)
    if data.kind=='withdrawal' and data.amount>current:
        raise HTTPException(409,'Withdrawal exceeds the amount recorded for this goal.')
    db.add(GoalEntry(goal_id=goal.id,kind=data.kind,amount=data.amount,entry_date=data.entry_date,note=data.note))
    db.commit();return goal_summary(db,goal)

@router.delete('/goals/{goal_id}')
def delete_goal(goal_id: int,db: DB,user: CurrentUser):
    goal=mine(db,SavingsGoal,goal_id,user.id)
    # SQLite tests use FK cascades; on PostgreSQL these are enforced by the migration.
    db.delete(goal);db.commit()
    return {'deleted':True,'id':goal_id}


# ---------------- Manual investments ----------------
class AssetInput(BaseModel):
    symbol: str = Field(min_length=1,max_length=24)
    name: str = Field(min_length=1,max_length=120)
    asset_type: Literal['stock','etf','crypto','fund','other'] = 'stock'

class TradeInput(BaseModel):
    side: Literal['buy','sell']
    quantity: Decimal = Field(gt=0,max_digits=22,decimal_places=8)
    unit_price: Decimal = Field(gt=0,max_digits=22,decimal_places=8)
    fee: Decimal = Field(default=ZERO,ge=0,max_digits=18,decimal_places=2)
    traded_on: date
    note: str | None = Field(default=None,max_length=250)

class MarkInput(BaseModel):
    price: Decimal = Field(gt=0,max_digits=22,decimal_places=8)
    marked_on: date


def asset_trades(db,asset_id:int):
    return list(db.scalars(select(InvestmentTrade).where(InvestmentTrade.asset_id==asset_id)
                           .order_by(InvestmentTrade.traded_on,InvestmentTrade.id)).all())


def cost_ledger(trades:list[InvestmentTrade]):
    """Moving-average cost basis in USD. Fee included. Reject historical oversells."""
    qty=ZERO;basis=ZERO;realized=ZERO
    for trade in trades:
        amount=trade.quantity*trade.unit_price
        if trade.side=='buy':
            qty+=trade.quantity;basis+=amount+trade.fee
        else:
            if trade.quantity>qty:
                raise HTTPException(409,'A sale would exceed holdings at that date. Check the trade history.')
            avg=basis/qty
            allocated=avg*trade.quantity
            basis-=allocated;qty-=trade.quantity
            realized+=amount-trade.fee-allocated
            if qty==ZERO:basis=ZERO
    return qty,basis,realized


def investment_view(db,user_id:int):
    assets=list(db.scalars(select(InvestmentAsset).where(InvestmentAsset.user_id==user_id)
                           .order_by(InvestmentAsset.symbol).limit(250)).all())
    result=[];total_basis=ZERO;marked_value=ZERO;unrealized=ZERO;realized_total=ZERO;unpriced=0
    for asset in assets:
        trades=asset_trades(db,asset.id)
        qty,basis,realized=cost_ledger(trades)
        total_basis+=basis;realized_total+=realized
        value=qty*asset.marked_price if asset.marked_price is not None and qty>0 else None
        if value is not None:
            marked_value+=value;unrealized+=value-basis
        elif qty>0:unpriced+=1
        result.append(dict(id=asset.id,symbol=asset.symbol,name=asset.name,asset_type=asset.asset_type,
            quantity=precise(qty),cost_basis=money(basis),average_cost=precise(basis/qty) if qty else None,
            marked_price=precise(asset.marked_price) if asset.marked_price is not None else None,
            marked_on=asset.marked_on.isoformat() if asset.marked_on else None,
            marked_value=money(value) if value is not None else None,
            unrealized=money(value-basis) if value is not None else None,
            realized=money(realized),
            trades=[dict(id=t.id,side=t.side,quantity=precise(t.quantity),unit_price=precise(t.unit_price),
                         fee=money(t.fee),traded_on=t.traded_on.isoformat(),note=t.note)
                    for t in reversed(trades[-100:])]))
    return dict(assets=result,summary=dict(open_cost_basis=money(total_basis),marked_value=money(marked_value),
        unrealized_on_priced_assets=money(unrealized),realized=money(realized_total),
        unpriced_holdings=unpriced),
        note='Manually recorded investments. Prices are user-entered snapshots, never live quotes. Portfolio values exclude unpriced holdings; no bank transactions or trades are executed.')

@router.get('/investments')
def list_investments(db: DB,user: CurrentUser):
    return investment_view(db,user.id)

@router.post('/investments/assets',status_code=201)
def create_asset(data: AssetInput,db: DB,user: CurrentUser):
    symbol=normalize(data.symbol,24).upper()
    if not re.fullmatch(r'[A-Z0-9][A-Z0-9.^-]{0,23}',symbol):
        raise HTTPException(422,'Use a symbol with letters, digits, dots, dashes, or ^.')
    item=InvestmentAsset(user_id=user.id,symbol=symbol,name=normalize(data.name,120),asset_type=data.asset_type)
    db.add(item)
    try:db.commit()
    except IntegrityError:
        db.rollback();raise HTTPException(409,'This symbol already exists in your portfolio.')
    return investment_view(db,user.id)

@router.post('/investments/assets/{asset_id}/trades',status_code=201)
def create_trade(asset_id:int,data:TradeInput,db:DB,user:CurrentUser):
    asset=mine(db,InvestmentAsset,asset_id,user.id,lock=True)
    if data.quantity * data.unit_price + data.fee > Decimal('999999999999999.99'):
        raise HTTPException(422,'Trade value exceeds the supported recording limit.')
    item=InvestmentTrade(asset_id=asset.id,side=data.side,quantity=data.quantity,
                         unit_price=data.unit_price,fee=data.fee,traded_on=data.traded_on,note=data.note)
    db.add(item);db.flush()
    try:cost_ledger(asset_trades(db,asset.id))
    except HTTPException:
        db.rollback();raise
    db.commit();return investment_view(db,user.id)

@router.delete('/investments/assets/{asset_id}/trades/{trade_id}')
def delete_latest_trade(asset_id:int,trade_id:int,db:DB,user:CurrentUser):
    asset=mine(db,InvestmentAsset,asset_id,user.id,lock=True)
    trades=asset_trades(db,asset.id)
    if not trades or trades[-1].id!=trade_id:
        raise HTTPException(409,'For accurate cost basis, only the latest trade by date can be undone.')
    db.delete(trades[-1]);db.commit()
    return investment_view(db,user.id)

@router.put('/investments/assets/{asset_id}/price')
def mark_asset(asset_id:int,data:MarkInput,db:DB,user:CurrentUser):
    asset=mine(db,InvestmentAsset,asset_id,user.id,lock=True)
    qty, _basis, _realized=cost_ledger(asset_trades(db,asset.id))
    if qty * data.price > Decimal('999999999999999.99'):
        raise HTTPException(422,'Marked value exceeds the supported recording limit.')
    asset.marked_price=data.price;asset.marked_on=data.marked_on
    db.commit();return investment_view(db,user.id)

@router.delete('/investments/assets/{asset_id}')
def delete_asset(asset_id:int,db:DB,user:CurrentUser):
    asset=mine(db,InvestmentAsset,asset_id,user.id)
    if asset_trades(db,asset.id):
        raise HTTPException(409,'Remove the latest trades first before deleting this asset.')
    db.delete(asset);db.commit()
    return investment_view(db,user.id)
