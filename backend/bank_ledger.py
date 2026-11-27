"""Copy linked-bank transactions into the ledger so every total sees them.

The raw bank data stays in plaid_transactions (a cache refreshed by Plaid). For each linked
account with "Count in totals" on, posted transactions are copied into `transactions` as
read-only rows with source='bank'. Overview, Budgets, Analytics, Subscriptions and G AI then
count bank activity with no special cases.

Rules:
* Plaid amounts are positive for money out. Money out -> expense. Money in -> income only when
  Plaid calls it income (paychecks, interest); money back from a merchant is a refund, which
  reduces spending instead of inflating income.
* Transfers between the customer's own accounts and credit-card payments are not income or
  spending, so they are not copied.
* Pending transactions wait until they post. Hidden transactions are skipped.
* A bank transaction that matches an existing manual, imported or receipt entry (same type and
  amount, within 3 days) is linked to that entry instead of being added a second time.
* The customer's category changes and hidden choices are stored on the bank transaction, so
  they survive every re-sync.
"""
from __future__ import annotations

from datetime import timedelta
from decimal import Decimal

from sqlalchemy import and_, func, select

from backend.models import Transaction
from backend.plaid_models import PlaidAccount, PlaidItem, PlaidTransaction

MATCH_WINDOW_DAYS = 3

# Plaid personal-finance categories -> the app's categories (shared with statement imports).
DETAILED = {
    'FOOD_AND_DRINK_GROCERIES': 'Groceries',
    'RENT_AND_UTILITIES_RENT': 'Rent',
    'ENTERTAINMENT_TV_AND_MOVIES': 'Subscriptions',
    'ENTERTAINMENT_MUSIC_AND_AUDIO': 'Subscriptions',
    'GENERAL_SERVICES_INSURANCE': 'Insurance',
    'TRANSPORTATION_GAS': 'Transportation',
}
PRIMARY = {
    'FOOD_AND_DRINK': 'Dining',
    'TRANSPORTATION': 'Transportation',
    'TRAVEL': 'Travel',
    'GENERAL_MERCHANDISE': 'Shopping',
    'RENT_AND_UTILITIES': 'Utilities',
    'ENTERTAINMENT': 'Entertainment',
    'MEDICAL': 'Health',
    'PERSONAL_CARE': 'Personal care',
    'GENERAL_SERVICES': 'Services',
    'HOME_IMPROVEMENT': 'Home',
    'LOAN_PAYMENTS': 'Debt payments',
    'BANK_FEES': 'Fees',
    'GOVERNMENT_AND_NON_PROFIT': 'Taxes & donations',
    'INCOME': 'Income',
}
TRANSFER_PRIMARY = {'TRANSFER_IN', 'TRANSFER_OUT'}
TRANSFER_DETAILED = {'LOAN_PAYMENTS_CREDIT_CARD_PAYMENT'}


def app_category(primary: str | None, detailed: str | None) -> str:
    if detailed and detailed in DETAILED:
        return DETAILED[detailed]
    return PRIMARY.get((primary or '').upper(), 'Other')


def classify(ptx: PlaidTransaction) -> tuple[str | None, str]:
    """(kind, category) for a bank transaction; kind None = not income or spending (transfer/zero)."""
    primary, detailed = (ptx.category or '').upper(), (ptx.detailed_category or '').upper()
    amount = Decimal(str(ptx.amount))
    if primary in TRANSFER_PRIMARY or detailed in TRANSFER_DETAILED or amount == 0:
        return None, 'Transfer'
    if amount > 0:
        kind = 'expense'
    else:
        kind = 'income' if primary == 'INCOME' else 'refund'
    category = ptx.user_category or ('Income' if kind == 'income' else app_category(primary, detailed))
    return kind, category[:100]


def describe(ptx: PlaidTransaction) -> str:
    return (ptx.merchant_name or ptx.name or 'Bank transaction')[:500]


def _find_match(db, user_id: int, kind: str, amount: Decimal, ptx: PlaidTransaction, taken: set[int]):
    window = (ptx.posted_on - timedelta(days=MATCH_WINDOW_DAYS), ptx.posted_on + timedelta(days=MATCH_WINDOW_DAYS))
    candidates = db.scalars(select(Transaction).where(
        Transaction.user_id == user_id, Transaction.source != 'bank', Transaction.plaid_transaction_id.is_(None),
        Transaction.kind == kind, Transaction.amount == amount,
        Transaction.transaction_date >= window[0], Transaction.transaction_date <= window[1])).all()
    candidates = [c for c in candidates if c.id not in taken]
    if not candidates:
        return None
    return min(candidates, key=lambda c: (abs((c.transaction_date - ptx.posted_on).days), c.id))


def sync_user_ledger(db, user_id: int) -> dict:
    """Bring the user's bank-sourced ledger rows in line with their bank cache. Caller commits."""
    accounts = {a.plaid_account_id: a for a in db.scalars(
        select(PlaidAccount).join(PlaidItem, PlaidItem.id == PlaidAccount.item_id).where(PlaidItem.user_id == user_id)).all()}
    bank_rows = db.scalars(select(PlaidTransaction).join(PlaidItem, PlaidItem.id == PlaidTransaction.item_id)
                           .where(PlaidItem.user_id == user_id)).all()
    linked = {t.plaid_transaction_id: t for t in db.scalars(select(Transaction).where(
        Transaction.user_id == user_id, Transaction.plaid_transaction_id.is_not(None))).all()}
    stats = {'added': 0, 'updated': 0, 'matched': 0, 'removed': 0}
    taken: set[int] = set()

    for ptx in bank_rows:
        account = accounts.get(ptx.plaid_account_id)
        kind, category = classify(ptx)
        counts = bool(account and account.include_in_totals and not ptx.pending and not ptx.hidden and kind)
        row = linked.get(ptx.id)
        if not counts:
            if row is not None:
                if row.source == 'bank':
                    db.delete(row)
                    stats['removed'] += 1
                else:
                    row.plaid_transaction_id = None  # unlink the customer's own entry, never delete it
            continue
        amount = abs(Decimal(str(ptx.amount))).quantize(Decimal('0.01'))
        if row is not None:
            if row.source == 'bank':
                changed = (row.kind, row.amount, row.category, row.description, row.transaction_date, row.plaid_account_id) != \
                          (kind, amount, category, describe(ptx), ptx.posted_on, account.id)
                row.kind, row.amount, row.category = kind, amount, category
                row.description, row.transaction_date, row.plaid_account_id = describe(ptx), ptx.posted_on, account.id
                stats['updated'] += int(changed)
            taken.add(row.id)
            continue
        match = _find_match(db, user_id, kind, amount, ptx, taken)
        if match is not None:
            match.plaid_transaction_id = ptx.id
            taken.add(match.id)
            stats['matched'] += 1
            continue
        new = Transaction(user_id=user_id, kind=kind, amount=amount, category=category, description=describe(ptx),
                          transaction_date=ptx.posted_on, source='bank', plaid_transaction_id=ptx.id,
                          plaid_account_id=account.id)
        db.add(new)
        db.flush()
        taken.add(new.id)
        stats['added'] += 1

    # Bank rows whose bank transaction disappeared (Plaid removed it) are removed too.
    for orphan in db.scalars(select(Transaction).where(
            Transaction.user_id == user_id, Transaction.source == 'bank', Transaction.plaid_transaction_id.is_(None))).all():
        db.delete(orphan)
        stats['removed'] += 1
    db.flush()
    return stats


def bank_match_for(db, user_id: int, kind: str, amount: Decimal, on) -> bool:
    """True if a counted bank transaction already covers this entry (used by statement imports)."""
    window = (on - timedelta(days=MATCH_WINDOW_DAYS), on + timedelta(days=MATCH_WINDOW_DAYS))
    return db.scalar(select(func.count(Transaction.id)).where(and_(
        Transaction.user_id == user_id, Transaction.source == 'bank', Transaction.kind == kind,
        Transaction.amount == amount, Transaction.transaction_date >= window[0],
        Transaction.transaction_date <= window[1]))) > 0
