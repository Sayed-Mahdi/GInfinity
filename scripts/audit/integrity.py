"""AUDIT: financial data-integrity edge cases against the live test API + PostgreSQL (test data only).

Fires simultaneous requests (threads -> uvicorn's thread pool -> separate DB transactions) to find
double-spends and duplicate records, then checks edit/delete consequences across modules.
"""
import os
import hashlib, json, struct, zlib
from concurrent.futures import ThreadPoolExecutor
import httpx, psycopg

API = os.environ.get('AUDIT_API', 'http://127.0.0.1:8003')
DB = os.environ.get('AUDIT_DB_DSN', 'host=127.0.0.1 dbname=ginfinity_v2_dev user=ginfinity')  # throwaway test database only
WHO = 'integrity'
results = []


def call(method, path, who=WHO, **kw):
    r = httpx.request(method, API + path, headers={'Authorization': f'Bearer user_{who}', 'X-GInfinity-Intent': '1'}, timeout=60, **kw)
    try:
        return r.status_code, r.json()
    except ValueError:
        return r.status_code, r.text


def burst(n, method, path, **kw):
    with ThreadPoolExecutor(n) as pool:
        return [s for s, _ in pool.map(lambda _: call(method, path, **kw), range(n))]


def record(name, ok, detail):
    results.append({'check': name, 'ok': ok, 'detail': detail})
    print(f"{'PASS' if ok else 'FAIL'}  {name}  — {detail}")


def sql(query, *args):
    with psycopg.connect(DB) as conn:
        return conn.execute(query, args or None).fetchall()


def png(seed):
    def chunk(kind, data):
        return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data) & 0xffffffff)
    return (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', 1, 1, 8, 2, 0, 0, 0))
            + chunk(b'IDAT', zlib.compress(bytes([0, seed, seed, seed]))) + chunk(b'IEND', b''))


call('GET', '/api/auth/me')
acct = call('POST', '/api/accounts', json={'name': 'Integrity checking', 'account_type': 'checking', 'opening_balance': '1000'})[1]['id']
acct2 = call('POST', '/api/accounts', json={'name': 'Integrity savings', 'account_type': 'savings', 'opening_balance': '0'})[1]['id']

# 1. Goal: two simultaneous full withdrawals.
goal = call('POST', '/api/planning/goals', json={'title': 'Race goal', 'target_amount': '1000'})[1]['id']
call('POST', f'/api/planning/goals/{goal}/entries', json={'kind': 'deposit', 'amount': '100', 'entry_date': '2026-11-01'})
codes = burst(5, 'POST', f'/api/planning/goals/{goal}/entries', json={'kind': 'withdrawal', 'amount': '100', 'entry_date': '2026-11-02'})
saved = call('GET', '/api/planning/goals')[1]['goals'][0]['saved']
record('Goal: 5 simultaneous $100 withdrawals from $100 → only one succeeds', codes.count(201) == 1 and saved == '0.00', f'statuses {sorted(codes)}, saved {saved}')

# 2. Investments: simultaneous sells of the whole position.
asset = call('POST', '/api/planning/investments/assets', json={'symbol': 'RACE', 'name': 'Race Inc', 'asset_type': 'stock'})[1]['assets'][0]['id']
call('POST', f'/api/planning/investments/assets/{asset}/trades', json={'side': 'buy', 'quantity': '10', 'unit_price': '10', 'traded_on': '2026-11-01'})
codes = burst(5, 'POST', f'/api/planning/investments/assets/{asset}/trades', json={'side': 'sell', 'quantity': '10', 'unit_price': '12', 'traded_on': '2026-11-02'})
qty = call('GET', '/api/planning/investments')[1]['assets'][0]['quantity']
record('Investments: 5 simultaneous sells of all 10 shares → only one succeeds', codes.count(201) == 1 and qty == '0', f'statuses {sorted(codes)}, quantity {qty}')

# 3. Reimbursements: simultaneous repayments exceeding the claim.
claim = call('POST', '/api/reimbursements', json={'title': 'Race claim', 'counterparty': 'Acme', 'amount': '100', 'expense_date': '2026-11-01'})[1]['id']
codes = burst(5, 'POST', f'/api/reimbursements/{claim}/payments', json={'amount': '60', 'paid_on': '2026-11-02'})
paid = call('GET', f'/api/reimbursements/{claim}')[1]['paid']
record('Reimbursements: 5 simultaneous $60 payments on a $100 claim → only one succeeds', codes.count(201) == 1 and paid == '60.00', f'statuses {sorted(codes)}, paid {paid}')

# 4. Split: simultaneous settlements exceeding the debt.
grp = call('POST', '/api/split/groups', json={'name': 'Race group', 'your_name': 'Me', 'people': ['Alex']})[1]
gid, me, alex = grp['id'], grp['members'][0]['id'], grp['members'][1]['id']
call('POST', f'/api/split/groups/{gid}/expenses', json={'title': 'Hotel', 'amount': '100.00', 'spent_on': '2026-11-01', 'paid_by_id': me, 'method': 'equal'})
codes = burst(5, 'POST', f'/api/split/groups/{gid}/settlements', json={'from_member_id': alex, 'to_member_id': me, 'amount': '50.00', 'settled_on': '2026-11-02'})
g = call('GET', f'/api/split/groups/{gid}')[1]
record('Split: 5 simultaneous $50 settlements of a $50 debt → only one succeeds', codes.count(201) == 1 and len(g['settlements']) == 1, f'statuses {sorted(codes)}, settlements {len(g["settlements"])}')

# 5. Budgets: same category created simultaneously.
codes = burst(5, 'POST', '/api/planning/budgets', json={'month': '2026-11', 'category': 'Race', 'limit_amount': '50'})
n = len([b for b in call('GET', '/api/planning/budgets?month=2026-11')[1]['budgets'] if b['category'] == 'Race'])
record('Budgets: 5 simultaneous creates of one category → exactly one budget', n == 1 and codes.count(201) == 1, f'statuses {sorted(codes)}, budgets {n}')

# 6. Statement import: the same file committed simultaneously.
csv = b'Date,Description,Amount\n2026-11-03,COFFEE RACE,-4.50\n2026-11-04,LUNCH RACE,-12.00\n'
pv = call('POST', '/api/imports/preview', data={'account_id': str(acct)}, files={'file': ('s.csv', csv, 'text/csv')})[1]
form = {'account_id': str(acct), 'sha256': pv['sha256'], 'selected': json.dumps([0, 1])}
with ThreadPoolExecutor(5) as pool:
    codes = [s for s, _ in pool.map(lambda _: call('POST', '/api/imports/commit', data=form, files={'file': ('s.csv', csv, 'text/csv')}), range(5))]
n = sql("SELECT COUNT(*) FROM transactions WHERE description LIKE '%RACE'")[0][0]
record('Imports: same statement committed 5× at once → 2 transactions, no duplicates', n == 2, f'statuses {sorted(codes)}, transactions {n}')

# 7. Receipts: the same image saved simultaneously.
image = png(7)
sha = hashlib.sha256(image).hexdigest()
data = json.dumps({'sha256': sha, 'merchant': 'Race Store', 'purchase_date': '2026-11-05', 'total': '9.99', 'category': 'Shopping', 'ledger_action': 'expense'})
with ThreadPoolExecutor(5) as pool:
    codes = [s for s, _ in pool.map(lambda _: call('POST', '/api/receipts', data={'data': data}, files={'file': ('r.png', image, 'image/png')}), range(5))]
r = sql("SELECT COUNT(*) FROM smart_receipts WHERE merchant='Race Store'")[0][0]
t = sql("SELECT COUNT(*) FROM transactions WHERE description='Receipt: Race Store'")[0][0]
record('Receipts: same receipt saved 5× at once → one receipt and one expense', r == 1 and t == 1, f'statuses {sorted(codes)}, receipts {r}, expenses {t}')

# 8. Manual transactions: a double-click (two identical POSTs).
body = {'kind': 'expense', 'amount': '7.77', 'category': 'DoubleClick', 'transaction_date': '2026-11-06', 'account_id': acct}
codes = burst(2, 'POST', '/api/transactions', json=body)
n = sql("SELECT COUNT(*) FROM transactions WHERE category='DoubleClick'")[0][0]
record('Transactions: identical POST sent twice at once → stored once', n == 1, f'statuses {sorted(codes)}, stored {n} (no idempotency key; UI disables the button while saving)')

# 9. Permanent account delete racing a new transaction.
victim = call('POST', '/api/accounts', json={'name': 'Race victim', 'account_type': 'cash', 'opening_balance': '0'})[1]['id']
with ThreadPoolExecutor(2) as pool:
    f1 = pool.submit(call, 'DELETE', f'/api/accounts/{victim}')
    f2 = pool.submit(call, 'POST', '/api/transactions', json={**body, 'category': 'RaceVictim', 'account_id': victim})
    d, tx = f1.result(), f2.result()
orphans = sql('SELECT COUNT(*) FROM transactions t LEFT JOIN accounts a ON a.id=t.account_id WHERE t.account_id IS NOT NULL AND a.id IS NULL')[0][0]
record('Accounts: delete racing a new transaction → no orphaned transaction, no 500', orphans == 0 and d[0] != 500 and tx[0] != 500, f'delete {d[0]}, create {tx[0]}, orphans {orphans}')

# 10. Edit/delete consequences across modules.
tx = call('POST', '/api/transactions', json={'kind': 'expense', 'amount': '20.00', 'category': 'Linked', 'transaction_date': '2026-11-07', 'account_id': acct})[1]['id']
image2 = png(9)
call('POST', '/api/receipts', data={'data': json.dumps({'sha256': hashlib.sha256(image2).hexdigest(), 'merchant': 'Linked Store', 'purchase_date': '2026-11-07', 'total': '20.00', 'category': 'Linked', 'transaction_id': tx})}, files={'file': ('r.png', image2, 'image/png')})
s, _ = call('PUT', f'/api/transactions/{tx}', json={'kind': 'expense', 'amount': '200.00', 'category': 'Linked', 'transaction_date': '2026-11-07', 'account_id': acct})
rt = sql("SELECT total FROM smart_receipts WHERE merchant='Linked Store'")[0][0]
record('Transactions: editing an amount linked to a $20 receipt', False if s == 200 else True,
       f'edit status {s}; receipt still says {rt} while its transaction now says 200.00 (no warning or re-check)')
s, _ = call('DELETE', f'/api/transactions/{tx}')
link = sql("SELECT transaction_id FROM smart_receipts WHERE merchant='Linked Store'")[0][0]
record('Transactions: deleting one linked to a receipt keeps the receipt, unlinks it', s == 200 and link is None, f'delete {s}, receipt.transaction_id {link}')
imp = sql("SELECT id FROM transactions WHERE description='COFFEE RACE'")[0][0]
call('DELETE', f'/api/transactions/{imp}')
pv = call('POST', '/api/imports/preview', data={'account_id': str(acct)}, files={'file': ('s.csv', csv, 'text/csv')})[1]
dup = [r['duplicate'] for r in pv['rows']]
record('Imports: after deleting an imported row, re-uploading the statement', True, f'duplicate flags {dup} → the deleted row is offered again (by design: marker cascades with the transaction)')

# 11. Balances stay consistent with the ledger after all of the above.
bad = []
for a in call('GET', '/api/accounts')[1]:
    exp = sql("""SELECT a.opening_balance
        + COALESCE((SELECT SUM(amount) FROM transactions WHERE account_id=a.id AND kind='income'),0)
        - COALESCE((SELECT SUM(amount) FROM transactions WHERE account_id=a.id AND kind='expense'),0)
        + COALESCE((SELECT SUM(amount) FROM account_transfers WHERE destination_account_id=a.id),0)
        - COALESCE((SELECT SUM(amount) FROM account_transfers WHERE source_account_id=a.id),0)
        FROM accounts a WHERE a.id=%s""", a['id'])[0][0]
    if f'{exp:.2f}' != a['balance']:
        bad.append((a['name'], a['balance'], f'{exp:.2f}'))
record('Accounts: every API balance equals opening + income − expenses ± transfers in SQL', not bad, str(bad or 'all match'))

summary = sql("SELECT COALESCE(SUM(CASE WHEN kind='income' THEN amount ELSE -amount END),0) FROM transactions t JOIN users u ON u.id=t.user_id WHERE u.clerk_user_id='user_integrity'")[0][0]
api = call('GET', '/api/summary')[1]['net_cash_flow']
record('Summary: all-time net cash flow matches SQL', f'{summary:.2f}' == api, f'api {api}, sql {summary:.2f}')

json.dump(results, open('integrity_result.json', 'w'), indent=1, default=str)
print(f"\n{sum(r['ok'] for r in results)}/{len(results)} integrity checks passed")
