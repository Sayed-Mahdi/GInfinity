"""Linked-bank transactions in the ledger: counting, refunds, transfers, matching, overrides."""
from datetime import date, datetime, timedelta, timezone

from sqlalchemy import text
from sqlalchemy.orm import Session

from backend import plaid_api
from backend.plaid_models import PlaidAccount, PlaidItem, PlaidTransaction
from backend.user_models import User
from test_v04 import account, bearer, fixture_app  # noqa: F401  (pytest fixture reuse)

A, B = bearer('test-token-a'), bearer('test-token-b')
TODAY = date.today()
D = lambda days_ago: TODAY - timedelta(days=days_ago)  # noqa: E731

# Plaid convention: positive = money out.
BANK = [
    # name, amount, primary, detailed, days_ago, pending
    ('Whole Foods', '54.20', 'FOOD_AND_DRINK', 'FOOD_AND_DRINK_GROCERIES', 3, False),
    ('Chipotle', '12.50', 'FOOD_AND_DRINK', 'FOOD_AND_DRINK_RESTAURANT', 4, False),
    ('ACME PAYROLL', '-2000.00', 'INCOME', 'INCOME_WAGES', 5, False),
    ('United Airlines', '-120.00', 'TRAVEL', 'TRAVEL_FLIGHTS', 6, False),        # refund
    ('United Airlines', '300.00', 'TRAVEL', 'TRAVEL_FLIGHTS', 20, False),        # original ticket
    ('Transfer to savings', '500.00', 'TRANSFER_OUT', 'TRANSFER_OUT_ACCOUNT_TRANSFER', 7, False),
    ('Credit card payment', '250.00', 'LOAN_PAYMENTS', 'LOAN_PAYMENTS_CREDIT_CARD_PAYMENT', 8, False),
    ('Coffee shop', '4.75', 'FOOD_AND_DRINK', 'FOOD_AND_DRINK_COFFEE', 1, True),  # pending
    ('Netflix', '15.49', 'ENTERTAINMENT', 'ENTERTAINMENT_TV_AND_MOVIES', 2, False),
    ('Netflix', '15.49', 'ENTERTAINMENT', 'ENTERTAINMENT_TV_AND_MOVIES', 32, False),
    ('Netflix', '15.49', 'ENTERTAINMENT', 'ENTERTAINMENT_TV_AND_MOVIES', 62, False),
]


def seed_bank(engine, clerk='user_a', environment='sandbox', rows=BANK):
    with Session(engine) as db:
        owner = db.query(User).filter(User.clerk_user_id == clerk).one()
        item = PlaidItem(user_id=owner.id, plaid_item_id=f'item-{clerk}', access_token_encrypted='x',
                         institution_name='Chase', environment=environment,
                         last_transactions_sync_at=datetime.now(timezone.utc))
        db.add(item); db.flush()
        acct = PlaidAccount(item_id=item.id, plaid_account_id=f'acc-{clerk}', name='Plaid Checking', account_type='depository',
                            currency='USD', current_balance=1000, include_in_totals=(environment == 'production'))
        db.add(acct); db.flush()
        for i, (name, amount, primary, detailed, ago, pending) in enumerate(rows):
            db.add(PlaidTransaction(item_id=item.id, plaid_transaction_id=f'tx-{clerk}-{i}', plaid_account_id=acct.plaid_account_id,
                                    name=name, merchant_name=name, amount=amount, posted_on=D(ago), pending=pending,
                                    category=primary, detailed_category=detailed))
        db.commit()
        return item.id, acct.id


def ledger(engine, clerk='user_a'):
    with Session(engine) as db:
        return db.execute(text('''SELECT t.description, t.kind, t.amount, t.category, t.source FROM transactions t
            JOIN users u ON u.id = t.user_id WHERE u.clerk_user_id = :c ORDER BY t.transaction_date, t.id'''), {'c': clerk}).all()


def summary(client, headers=A):
    return client.get('/api/summary', headers=headers).json()


def bank_rows(client, headers=A):
    return {(r['name'], r['amount']): r for r in client.get('/api/plaid/transactions', headers=headers).json()['transactions']}


def test_test_bank_is_not_counted_until_switched_on(fixture_app):
    a, _, engine = fixture_app
    assert a.get('/api/accounts', headers=A).status_code == 200
    _, acct = seed_bank(engine)
    assert ledger(engine) == [] and summary(a)['total_expenses'] == '0.00'
    rows = bank_rows(a)
    assert rows[('Whole Foods', '54.20')]['counted'] is False

    on = a.patch(f'/api/plaid/accounts/{acct}', headers=A, json={'include_in_totals': True})
    assert on.status_code == 200 and on.json()['ledger']['added'] == 8  # 6 expenses, 1 paycheck, 1 refund
    off = a.patch(f'/api/plaid/accounts/{acct}', headers=A, json={'include_in_totals': False})
    assert off.json()['ledger']['removed'] == 8 and ledger(engine) == []


def test_real_bank_counts_with_refunds_transfers_pending_and_categories(fixture_app):
    a, _, engine = fixture_app
    assert a.get('/api/accounts', headers=A).status_code == 200
    seed_bank(engine, environment='production')
    a.post('/api/plaid/auto-sync', headers=A)  # recently synced -> no Plaid call, ledger still updated
    rows = {(d, k, f'{amt:.2f}', c, s) for d, k, amt, c, s in ledger(engine)}
    assert ('Whole Foods', 'expense', '54.20', 'Groceries', 'bank') in rows       # detailed category wins
    assert ('Chipotle', 'expense', '12.50', 'Dining', 'bank') in rows
    assert ('ACME PAYROLL', 'income', '2000.00', 'Income', 'bank') in rows
    assert ('United Airlines', 'refund', '120.00', 'Travel', 'bank') in rows      # money back is a refund, not income
    assert ('Netflix', 'expense', '15.49', 'Subscriptions', 'bank') in rows
    names = [r[0] for r in rows]
    assert 'Transfer to savings' not in names and 'Credit card payment' not in names and 'Coffee shop' not in names

    s = summary(a)
    assert s['total_income'] == '2000.00'                                      # the refund did not inflate income
    assert s['total_expenses'] == f"{54.20 + 12.50 + 300 - 120 + 3 * 15.49:.2f}"  # net of the refund
    travel = {c['category']: c['total'] for c in a.get('/api/analytics/categories', headers=A).json()['categories']}
    assert travel['Travel'] == '180.00'
    labels = bank_rows(a)
    assert labels[('Transfer to savings', '500.00')]['kind'] == 'transfer' and labels[('Transfer to savings', '500.00')]['counted'] is False
    assert labels[('Coffee shop', '4.75')]['counted'] is False                  # pending waits until it posts

    month = TODAY.strftime('%Y-%m')
    budget = a.post('/api/planning/budgets', headers=A, json={'month': month, 'category': 'Groceries', 'limit_amount': '100'}).json()
    grocery = next(b for b in budget['budgets'] if b['category'] == 'Groceries')
    assert grocery['spent'] == ('54.20' if D(3).month == TODAY.month else '0.00')

    subs = a.get('/api/subscriptions', headers=A).json()['items']
    netflix = next(s for s in subs if 'NETFLIX' in s['merchant'].upper())
    assert netflix['source'] == 'bank' and netflix['frequency'] == 'monthly'
    confirmed = a.put(f"/api/subscriptions/{netflix['key']}", headers=A, json={'action': 'confirm'})
    assert confirmed.status_code == 200
    netflix = next(s for s in a.get('/api/subscriptions', headers=A).json()['items'] if s['key'] == netflix['key'])
    assert netflix['status'] in ('confirmed', 'likely')


def test_bank_rows_are_read_only_but_can_be_recategorized_and_hidden(fixture_app):
    a, _, engine = fixture_app
    assert a.get('/api/accounts', headers=A).status_code == 200
    seed_bank(engine, environment='production')
    a.post('/api/plaid/auto-sync', headers=A)
    tx = next(t for t in a.get('/api/transactions?limit=1000', headers=A).json() if t['description'] == 'Chipotle')
    assert tx['source'] == 'bank'
    body = {'kind': 'expense', 'amount': '1.00', 'category': 'X', 'transaction_date': str(TODAY)}
    assert a.put(f"/api/transactions/{tx['id']}", headers=A, json=body).status_code == 409
    assert a.delete(f"/api/transactions/{tx['id']}", headers=A).status_code == 409

    bank_id = tx['plaid_transaction_id']
    a.patch(f'/api/plaid/transactions/{bank_id}', headers=A, json={'category': 'Lunch'})
    a.post('/api/plaid/auto-sync', headers=A)  # re-syncs keep the customer's category
    assert ('Chipotle', 'Lunch') in {(d, c) for d, _, _, c, _ in ledger(engine)}
    a.patch(f'/api/plaid/transactions/{bank_id}', headers=A, json={'hidden': True})
    assert 'Chipotle' not in [d for d, *_ in ledger(engine)]
    a.patch(f'/api/plaid/transactions/{bank_id}', headers=A, json={'hidden': False, 'reset_category': True})
    assert ('Chipotle', 'Dining') in {(d, c) for d, _, _, c, _ in ledger(engine)}
    # Another customer can't touch it.
    assert a.patch(f'/api/plaid/transactions/{bank_id}', headers=B, json={'hidden': True}).status_code == 404


def test_matching_manual_and_imported_entries_are_not_counted_twice(fixture_app):
    a, _, engine = fixture_app
    acct = a.post('/api/accounts', headers=A, json=account('Cash')).json()['id']
    # The customer typed the grocery run in by hand two days later.
    manual = a.post('/api/transactions', headers=A, json={'kind': 'expense', 'amount': '54.20', 'category': 'Food',
                                                          'transaction_date': str(D(1)), 'account_id': acct}).json()
    _, plaid_acct = seed_bank(engine, environment='production')
    a.post('/api/plaid/auto-sync', headers=A)
    groceries = [r for r in ledger(engine) if f'{r[2]:.2f}' == '54.20']
    assert len(groceries) == 1 and groceries[0][4] == 'manual'  # linked, not duplicated

    # A statement row for the same restaurant charge is flagged and skipped.
    csv = f'Date,Description,Amount\n{D(4)},CHIPOTLE 123,-12.50\n{D(9)},NEW SHOP,-8.00\n'.encode()
    preview = a.post('/api/imports/preview', headers=A, data={'account_id': str(acct)}, files={'file': ('s.csv', csv, 'text/csv')}).json()
    flags = {r['description']: (r['duplicate'], r['duplicate_reason']) for r in preview['rows']}
    assert flags == {'CHIPOTLE 123': (True, 'bank'), 'NEW SHOP': (False, None)}
    done = a.post('/api/imports/commit', headers=A, data={'account_id': str(acct), 'sha256': preview['sha256'], 'selected': '[0, 1]'},
                  files={'file': ('s.csv', csv, 'text/csv')}).json()
    assert done['imported'] == 1 and done['duplicate_skipped'] == 1

    # Turning the bank off unlinks the manual entry but never deletes it.
    a.patch(f'/api/plaid/accounts/{plaid_acct}', headers=A, json={'include_in_totals': False})
    remaining = ledger(engine)
    assert [r[4] for r in remaining] == ['import', 'manual'] or sorted(r[4] for r in remaining) == ['import', 'manual']
    assert manual['id'] in [t['id'] for t in a.get('/api/transactions?limit=1000', headers=A).json()]


def test_disconnect_removes_bank_entries_and_auto_sync_refreshes_stale_connections(fixture_app, monkeypatch):
    a, _, engine = fixture_app
    assert a.get('/api/accounts', headers=A).status_code == 200
    item, _ = seed_bank(engine, environment='production')
    with Session(engine) as db:
        db.execute(text('UPDATE plaid_items SET last_transactions_sync_at = :t'), {'t': datetime.now(timezone.utc) - timedelta(days=1)})
        db.commit()
    calls = []

    def fake(path, fields):
        calls.append(path)
        if path == '/accounts/get':
            return {'accounts': [{'account_id': 'acc-user_a', 'name': 'Plaid Checking', 'type': 'depository',
                                  'balances': {'current': 900, 'iso_currency_code': 'USD'}}]}
        if path == '/transactions/sync':
            return {'added': [{'transaction_id': 'tx-new', 'account_id': 'acc-user_a', 'name': 'Spotify', 'amount': 9.99,
                               'date': str(D(0)), 'pending': False,
                               'personal_finance_category': {'primary': 'ENTERTAINMENT', 'detailed': 'ENTERTAINMENT_MUSIC_AND_AUDIO'}}],
                    'modified': [], 'removed': [{'transaction_id': 'tx-user_a-1'}], 'next_cursor': 'c1', 'has_more': False}
        return {}
    monkeypatch.setattr(plaid_api, 'plaid_request', fake)
    monkeypatch.setattr(plaid_api, 'access_token', lambda item: 'token')
    result = a.post('/api/plaid/auto-sync', headers=A).json()
    assert result['refreshed'] == 1 and '/transactions/sync' in calls
    names = [r[0] for r in ledger(engine)]
    assert 'Spotify' in names and 'Chipotle' not in names  # new one added, one removed by the bank
    calls.clear()
    assert a.post('/api/plaid/auto-sync', headers=A).json()['refreshed'] == 0 and calls == []  # fresh: no Plaid call

    assert a.delete(f'/api/plaid/connections/{item}', headers=A).status_code == 200
    assert [r for r in ledger(engine) if r[4] == 'bank'] == []


def test_refunds_go_back_to_the_purchase_and_unmatched_money_back_is_income(fixture_app):
    a, _, engine = fixture_app
    assert a.get('/api/accounts', headers=A).status_code == 200
    seed_bank(engine, environment='production', rows=[
        ('Delta', '300.00', 'TRAVEL', 'TRAVEL_FLIGHTS', 30, False),             # purchase
        ('Delta', '-120.00', 'TRAVEL', 'TRAVEL_FLIGHTS', 10, False),            # partial refund: covered
        ('Delta', '-250.00', 'TRAVEL', 'TRAVEL_FLIGHTS', 5, False),             # more back than is left: income
        ('Best Buy', '200.00', 'GENERAL_MERCHANDISE', 'GENERAL_MERCHANDISE_ELECTRONICS', 200, False),
        ('Best Buy', '-200.00', 'GENERAL_MERCHANDISE', 'GENERAL_MERCHANDISE_ELECTRONICS', 3, False),  # >120 days later
        ('Rebate Co', '-40.00', 'GENERAL_MERCHANDISE', 'GENERAL_MERCHANDISE_OTHER', 2, False),        # never bought
        ('Target', '80.00', 'GENERAL_MERCHANDISE', 'GENERAL_MERCHANDISE_SUPERSTORES', 15, False),
        ('Target', '-30.00', 'GENERAL_MERCHANDISE', 'GENERAL_MERCHANDISE_SUPERSTORES', 4, False),
    ])
    a.post('/api/plaid/auto-sync', headers=A)
    got = {(d, k, f'{float(amt):.2f}', c) for d, k, amt, c, _ in ledger(engine)}
    assert ('Delta', 'refund', '120.00', 'Travel') in got
    assert ('Delta', 'income', '250.00', 'Other income') in got
    assert ('Best Buy', 'income', '200.00', 'Other income') in got     # purchase was over 120 days earlier
    assert ('Rebate Co', 'income', '40.00', 'Other income') in got

    # The refund follows the purchase's category, including one the customer chose.
    target = next(r for r in bank_rows(a).values() if r['name'] == 'Target' and r['amount'] == '80.00')
    a.patch(f"/api/plaid/transactions/{target['id']}", headers=A, json={'category': 'Home'})
    got = {(d, k, f'{float(amt):.2f}', c) for d, k, amt, c, _ in ledger(engine)}
    assert ('Target', 'refund', '30.00', 'Home') in got
    listed = bank_rows(a)
    assert (listed[('Target', '-30.00')]['kind'], listed[('Target', '-30.00')]['category']) == ('refund', 'Home')
    assert listed[('Rebate Co', '-40.00')]['kind'] == 'income'   # list and totals agree

    s = summary(a)
    assert s['total_income'] == f"{250 + 200 + 40:.2f}"
    assert s['total_expenses'] == f"{300 - 120 + 200 + 80 - 30:.2f}"
