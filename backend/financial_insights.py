"""Deterministic monthly spending comparisons from owner-scoped transactions.

No receipt amounts are added; receipts can duplicate ledger transactions.
"""
from __future__ import annotations

from datetime import date
from decimal import Decimal
from sqlalchemy import func, select

from backend.models import SPENDING_KINDS, Transaction, net_spending


def previous_month_start(start: date) -> date:
    return date(start.year - 1, 12, 1) if start.month == 1 else date(start.year, start.month - 1, 1)


def build_insights(db, user_id: int, start: date, end: date) -> dict:
    previous = previous_month_start(start)
    filters = [Transaction.user_id == user_id, Transaction.kind.in_(SPENDING_KINDS)]

    def category_rows(begin, finish):
        # Net of refunds, so money back from a merchant lowers that category's spending.
        return db.execute(
            select(Transaction.category, func.sum(net_spending()), func.count(Transaction.id))
            .where(*filters, Transaction.transaction_date >= begin, Transaction.transaction_date < finish)
            .group_by(Transaction.category)
        ).all()

    current = category_rows(start, end)
    older = category_rows(previous, start)
    by_current = {name: Decimal(str(amount)) for name, amount, _ in current}
    by_previous = {name: Decimal(str(amount)) for name, amount, _ in older}
    month_total = sum(by_current.values(), Decimal('0'))
    last_total = sum(by_previous.values(), Decimal('0'))
    rows = db.scalars(
        select(Transaction)
        .where(*filters, Transaction.kind == 'expense', Transaction.transaction_date >= start, Transaction.transaction_date < end)
        .order_by(Transaction.amount.desc(), Transaction.id.desc()).limit(1)
    ).all()
    highest = rows[0] if rows else None
    rises = sorted(
        ((key, val - by_previous.get(key, Decimal('0')))
         for key, val in by_current.items() if val > by_previous.get(key, Decimal('0'))),
        key=lambda entry: entry[1], reverse=True,
    )[:3]
    changes = [
        {'category': key[:100], 'increase': f'{increase:.2f}',
         'current': f'{by_current[key]:.2f}', 'previous': f'{by_previous.get(key, Decimal("0")):.2f}'}
        for key, increase in rises
    ]
    status = 'both_months' if older and current else ('current_only' if current else ('previous_only' if older else 'no_data'))
    return {
        'month': start.strftime('%Y-%m'),
        'previous_month': previous.strftime('%Y-%m'),
        'expense_total': f'{month_total:.2f}',
        'previous_expense_total': f'{last_total:.2f}',
        'change': f'{(month_total - last_total):.2f}',
        'data_status': status,
        'category_increases': changes,
        'top_category': ({'name': max(by_current, key=by_current.get),
                          'amount': f'{max(by_current.values()):.2f}'} if by_current else None),
        'largest_expense': ({'amount': f'{highest.amount:.2f}',
                             'description': (highest.description or highest.category)[:120],
                             'date': highest.transaction_date.isoformat()} if highest else None),
        'note': ('Comparison uses only recorded expenses. A missing month is not evidence of zero spending. '
                 'Receipt totals are never added separately.'),
    }
