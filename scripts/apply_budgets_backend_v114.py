#!/usr/bin/env python3
"""Strict, idempotent, additive v0.11.4 backend patch; preserves rest of planning endpoints."""
from pathlib import Path
from datetime import datetime
import shutil

models = Path('backend/planning_models.py')
api = Path('backend/planning_api.py')
if not models.exists() or not api.exists():
    raise SystemExit('ERROR: Run from ~/projects/ginfinity; backend source was not found.')
m = models.read_text()
a = api.read_text()
if 'class BudgetPreference(Base):' in m and 'def update_budget_settings(' in a:
    print('PASS: v0.11.4 budget backend already installed')
    raise SystemExit(0)
if ('class BudgetPreference(Base):' in m) != ('def update_budget_settings(' in a):
    raise SystemExit('ERROR: Partial patch found. Restore matching backend files before retrying.')
requires = [
    ('models', 'class SavingsGoal(Base):', m),
    ('api', 'from sqlalchemy import func, select', a),
    ('api', 'from backend.planning_models import Budget, SavingsGoal', a),
    ('api', 'def budget_view(db, user_id: int, month: str):', a),
    ('api', '    rows = db.execute(select(Transaction.category,func.sum(Transaction.amount)).where(', a),
    ('api', "        Transaction.transaction_date>=start,Transaction.transaction_date<end\n    ).group_by(Transaction.category)).all()", a),
    ('api', "        status = 'over' if spent>item.limit_amount else 'warning' if spent>=item.limit_amount*Decimal('.8') else 'healthy'", a),
    ('api', "@router.get('/budgets')", a),
]
for name, target, content in requires:
    if content.count(target) != 1:
        raise SystemExit(f'ERROR: Unexpected {name} code at {target!r}; no files changed.')
backup = Path.home() / 'ginfinity-backups' / ('budgets-v114-backend-' + datetime.now().strftime('%Y%m%d-%H%M%S'))
backup.mkdir(parents=True, exist_ok=True)
for p in [models, api]: shutil.copy2(p, backup / p.name)
model_patch = '''class BudgetPreference(Base):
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


'''
m = m.replace('from sqlalchemy import CheckConstraint, Date, DateTime, ForeignKey, Integer, Numeric, String, UniqueConstraint', 'from sqlalchemy import Boolean, CheckConstraint, Date, DateTime, ForeignKey, Integer, JSON, Numeric, String, UniqueConstraint')
m = m.replace('class SavingsGoal(Base):', model_patch + 'class SavingsGoal(Base):')
a = a.replace('from sqlalchemy import func, select', 'from sqlalchemy import Integer, column, false, func, or_, select, table')
a = a.replace('from backend.planning_models import Budget, SavingsGoal, GoalEntry, InvestmentAsset, InvestmentTrade', "from backend.planning_models import BudgetPreference, Budget, SavingsGoal, GoalEntry, InvestmentAsset, InvestmentTrade\nACCOUNT_TABLE = table('accounts', column('id', Integer), column('user_id', Integer))")
a = a.replace('from pydantic import BaseModel, Field', 'from pydantic import BaseModel, Field')
settings_patch = '''class BudgetSettingsInput(BaseModel):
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


'''
a = a.replace("@router.get('/budgets')", settings_patch + "@router.get('/budgets')")
a = a.replace('    rows = db.execute(select(Transaction.category,func.sum(Transaction.amount)).where(\n        Transaction.user_id==user_id,Transaction.kind==\'expense\',\n        Transaction.transaction_date>=start,Transaction.transaction_date<end\n    ).group_by(Transaction.category)).all()', '''    prefs = budget_settings_payload(db, user_id)
    filters = [Transaction.user_id==user_id, Transaction.kind=='expense',
               Transaction.transaction_date>=start,Transaction.transaction_date<end]
    if prefs['selection_mode']=='selected':
        selected = prefs['selected_account_ids']
        account_filters = [Transaction.account_id.in_(selected)] if selected else []
        if prefs['include_unassigned']:
            account_filters.append(Transaction.account_id.is_(None))
        filters.append(or_(*account_filters) if account_filters else false())
    rows = db.execute(select(Transaction.category,func.sum(Transaction.amount)).where(
        *filters
    ).group_by(Transaction.category)).all()''')
a = a.replace("status = 'over' if spent>item.limit_amount else 'warning' if spent>=item.limit_amount*Decimal('.8') else 'healthy'", "status = 'over' if spent>item.limit_amount else 'warning' if spent>=item.limit_amount*Decimal(prefs['warning_threshold'])/100 else 'healthy'")
a = a.replace("note='Spending is calculated only from posted expense transactions. Split and reimbursement records are excluded.'", "note='Spending uses recorded expense transactions within the selected account scope. Transfers, splits and reimbursements without posted expenses are excluded.'")
models.write_text(m)
api.write_text(a)
print(f'PASS: v0.11.4 backend settings & account-scoped budgets installed; originals saved: {backup}')
