"""AUDIT: cross-user isolation sweep against the live test API + PostgreSQL (test data only).

Alice owns one of everything. Bob (unrelated) attacks every ID-based endpoint and then tries to
reference Alice's records from his own requests. Carol joins Alice's Split group by invite to
check member-vs-owner permissions. A full-database fingerprint before/after each phase detects
any change Bob causes even when the API reports an error.
"""
import os
import hashlib, json, struct, zlib
import httpx, psycopg

API = os.environ.get('AUDIT_API', 'http://127.0.0.1:8003')
DB = os.environ.get('AUDIT_DB_DSN', 'host=127.0.0.1 dbname=ginfinity_v2_dev user=ginfinity')  # throwaway test database only
IGNORE_TABLES = {'control_http_metrics', 'alembic_version'}
findings, passes = [], 0


def call(who, method, path, **kw):
    headers = {'X-GInfinity-Intent': '1'}
    if who:
        headers['Authorization'] = f'Bearer user_{who}'
    r = httpx.request(method, API + path, headers=headers, timeout=30, **kw)
    try:
        return r.status_code, r.json()
    except ValueError:
        return r.status_code, r.text


def ok(who, method, path, **kw):
    status, body = call(who, method, path, **kw)
    assert status < 300, (method, path, status, str(body)[:300])
    return body


def fingerprint():
    with psycopg.connect(DB) as conn:
        tables = [t for (t,) in conn.execute(
            "SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY 1") if t not in IGNORE_TABLES]
        result = {}
        for t in tables:
            rows = conn.execute(f'SELECT * FROM "{t}"').fetchall()
            result[t] = hashlib.sha256(repr(sorted(map(repr, rows))).encode()).hexdigest()[:16]
        return result


def diff(before, after):
    return sorted(t for t in after if before.get(t) != after[t])


def expect_denied(label, who, method, path, **kw):
    global passes
    status, body = call(who, method, path, **kw)
    if status < 300:
        findings.append((label, f'{method} {path}', status, str(body)[:200]))
        print(f'FAIL  {label}: {method} {path} -> {status} {str(body)[:160]}')
    else:
        passes += 1
    return status, body


def png():
    def chunk(kind, data):
        return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data) & 0xffffffff)
    return (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', 1, 1, 8, 2, 0, 0, 0))
            + chunk(b'IDAT', zlib.compress(b'\x00\xff\xff\xff')) + chunk(b'IEND', b''))


# ------------------------------------------------------------------ Alice's data
for who in ('alice', 'bob', 'carol'):
    ok(who, 'GET', '/api/auth/me')
A = {}
A['acct'] = ok('alice', 'POST', '/api/accounts', json={'name': 'Alice checking', 'account_type': 'checking', 'opening_balance': '1000'})['id']
A['acct2'] = ok('alice', 'POST', '/api/accounts', json={'name': 'Alice savings', 'account_type': 'savings', 'opening_balance': '500'})['id']
A['tx'] = ok('alice', 'POST', '/api/transactions', json={'kind': 'expense', 'amount': '42.00', 'category': 'AliceSecretCategory', 'description': 'Alice private purchase', 'transaction_date': '2026-11-10', 'account_id': A['acct']})['id']
A['transfer'] = ok('alice', 'POST', '/api/transfers', json={'source_account_id': A['acct'], 'destination_account_id': A['acct2'], 'amount': '10.00', 'transfer_date': '2026-11-11'})['id']
A['budget'] = ok('alice', 'POST', '/api/planning/budgets', json={'month': '2026-11', 'category': 'AliceSecretCategory', 'limit_amount': '100'})['budgets'][0]['id']
A['goal'] = ok('alice', 'POST', '/api/planning/goals', json={'title': 'Alice goal', 'target_amount': '1000'})['id']
ok('alice', 'POST', f"/api/planning/goals/{A['goal']}/entries", json={'kind': 'deposit', 'amount': '100', 'entry_date': '2026-11-10'})
inv = ok('alice', 'POST', '/api/planning/investments/assets', json={'symbol': 'ALIC', 'name': 'Alice Corp', 'asset_type': 'stock'})
A['asset'] = inv['assets'][0]['id']
inv = ok('alice', 'POST', f"/api/planning/investments/assets/{A['asset']}/trades", json={'side': 'buy', 'quantity': '5', 'unit_price': '10', 'fee': '0', 'traded_on': '2026-11-01'})
A['trade'] = inv['assets'][0]['trades'][0]['id']
A['manualsub'] = ok('alice', 'POST', '/api/manual-subscriptions', json={'name': 'Alice streaming', 'amount': '9.99'})['id']
A['claim'] = ok('alice', 'POST', '/api/reimbursements', json={'title': 'Alice claim', 'counterparty': 'Acme', 'amount': '300', 'expense_date': '2026-11-01'})['id']
A['payment'] = ok('alice', 'POST', f"/api/reimbursements/{A['claim']}/payments", json={'amount': '50', 'paid_on': '2026-11-05'})['payments'][0]['id']
grp = ok('alice', 'POST', '/api/split/groups', json={'name': 'Alice trip', 'your_name': 'Alice', 'people': ['Carol', 'Dave']})
A['group'] = grp['id']
members = {m['name']: m['id'] for m in grp['members']}
A['m_alice'], A['m_carol'], A['m_dave'] = members['Alice'], members['Carol'], members['Dave']
grp = ok('alice', 'POST', f"/api/split/groups/{A['group']}/expenses", json={'title': 'Alice dinner', 'amount': '30.00', 'spent_on': '2026-11-10', 'paid_by_id': A['m_alice'], 'method': 'equal'})
A['expense'] = grp['expenses'][0]['id']
A['expense_rev'] = grp['expenses'][0]['revision']
grp = ok('alice', 'POST', f"/api/split/groups/{A['group']}/settlements", json={'from_member_id': A['m_dave'], 'to_member_id': A['m_alice'], 'amount': '10.00', 'settled_on': '2026-11-11'})
A['settlement'] = grp['settlements'][0]['id']
ok('alice', 'POST', f"/api/split/groups/{A['group']}/chat", json={'body': 'Alice private chat message'})
invite = ok('alice', 'POST', f"/api/split/groups/{A['group']}/invites", json={'member_id': A['m_carol']})
ok('carol', 'POST', '/api/split/join', json={'code': invite['code']})
image = png()
sha = hashlib.sha256(image).hexdigest()
rec = ok('alice', 'POST', '/api/receipts', data={'data': json.dumps({'sha256': sha, 'merchant': 'Alice Store', 'purchase_date': '2026-11-10', 'total': '42.00', 'category': 'AliceSecretCategory', 'transaction_id': A['tx'], 'items': [{'name': 'Alice item'}]})}, files={'file': ('r.png', image, 'image/png')})
A['receipt'] = rec['id']
A['doc'] = ok('alice', 'POST', '/api/vault/documents', data={'title': 'Alice passport scan'}, files={'file': ('d.png', image[:-1] + b'\x82', 'image/png')})['id']
with psycopg.connect(DB) as conn:  # Plaid needs live keys; insert a sandbox connection directly.
    alice_id = conn.execute("SELECT id FROM users WHERE clerk_user_id='user_alice'").fetchone()[0]
    A['plaid'] = conn.execute("INSERT INTO plaid_items (user_id, plaid_item_id, access_token_encrypted, institution_name) VALUES (%s, 'item-alice', 'x', 'Alice Bank') RETURNING id", (alice_id,)).fetchone()[0]
    A['plaid_account'] = conn.execute("INSERT INTO plaid_accounts (item_id, plaid_account_id, name, account_type, currency, include_in_totals) VALUES (%s, 'acc-alice', 'Alice Bank Checking', 'depository', 'USD', true) RETURNING id", (A['plaid'],)).fetchone()[0]
    A['plaid_tx'] = conn.execute("INSERT INTO plaid_transactions (item_id, plaid_transaction_id, plaid_account_id, name, amount, posted_on, pending, category) VALUES (%s, 'tx-alice', 'acc-alice', 'Alice Bank Purchase', 25, CURRENT_DATE, false, 'GENERAL_MERCHANDISE') RETURNING id", (A['plaid'],)).fetchone()[0]
ok('alice', 'POST', f"/api/account-lifecycle/{A['acct2']}/archive")
print('Alice fixtures:', A)

# ------------------------------------------------------------------ Phase A: direct ID attacks by Bob
before = fingerprint()
g, e = A['group'], A['expense']
attacks = [
    ('GET', f"/api/accounts/{A['acct']}", None), ('PATCH', f"/api/accounts/{A['acct']}", {'name': 'pwned'}),
    ('DELETE', f"/api/accounts/{A['acct']}", None),
    ('GET', f"/api/account-lifecycle/{A['acct']}/impact", None), ('POST', f"/api/account-lifecycle/{A['acct']}/archive", None),
    ('POST', f"/api/account-lifecycle/{A['acct2']}/restore", None),
    ('DELETE', f"/api/account-lifecycle/{A['acct']}/permanent", {'confirm': 'DELETE', 'account_name': 'Alice checking', 'transaction_count': 1, 'transfer_count': 1, 'import_count': 0}),
    ('GET', f"/api/transactions/{A['tx']}", None),
    ('PUT', f"/api/transactions/{A['tx']}", {'kind': 'expense', 'amount': '1', 'category': 'x', 'transaction_date': '2026-11-10'}),
    ('DELETE', f"/api/transactions/{A['tx']}", None),
    ('PUT', f"/api/planning/budgets/{A['budget']}", {'category': 'x', 'limit_amount': '1'}), ('DELETE', f"/api/planning/budgets/{A['budget']}", None),
    ('PUT', f"/api/planning/goals/{A['goal']}", {'title': 'x', 'target_amount': '1'}), ('DELETE', f"/api/planning/goals/{A['goal']}", None),
    ('POST', f"/api/planning/goals/{A['goal']}/entries", {'kind': 'withdrawal', 'amount': '100', 'entry_date': '2026-11-10'}),
    ('POST', f"/api/planning/investments/assets/{A['asset']}/trades", {'side': 'sell', 'quantity': '5', 'unit_price': '1', 'traded_on': '2026-11-02'}),
    ('DELETE', f"/api/planning/investments/assets/{A['asset']}/trades/{A['trade']}", None),
    ('PUT', f"/api/planning/investments/assets/{A['asset']}/price", {'price': '1', 'marked_on': '2026-11-10'}),
    ('DELETE', f"/api/planning/investments/assets/{A['asset']}", None),
    ('PUT', f"/api/manual-subscriptions/{A['manualsub']}", {'name': 'x', 'amount': '1'}), ('DELETE', f"/api/manual-subscriptions/{A['manualsub']}", None),
    ('GET', f"/api/reimbursements/{A['claim']}", None),
    ('PUT', f"/api/reimbursements/{A['claim']}", {'title': 'xx', 'counterparty': 'xx', 'amount': '300', 'expense_date': '2026-11-01', 'revision': 2}),
    ('POST', f"/api/reimbursements/{A['claim']}/payments", {'amount': '1', 'paid_on': '2026-11-05'}),
    ('DELETE', f"/api/reimbursements/{A['claim']}/payments/{A['payment']}", None), ('DELETE', f"/api/reimbursements/{A['claim']}", None),
    ('GET', f'/api/split/groups/{g}', None), ('PATCH', f'/api/split/groups/{g}', {'name': 'pwned'}), ('DELETE', f'/api/split/groups/{g}', None),
    ('GET', f'/api/split/groups/{g}/chat', None), ('POST', f'/api/split/groups/{g}/chat', {'body': 'bob was here'}),
    ('POST', f'/api/split/groups/{g}/chat/read', None), ('GET', f'/api/split/groups/{g}/chat/unread', None),
    ('POST', f'/api/split/groups/{g}/expenses', {'title': 'x', 'amount': '1.00', 'spent_on': '2026-11-10', 'paid_by_id': A['m_alice'], 'method': 'equal'}),
    ('PUT', f'/api/split/groups/{g}/expenses/{e}', {'title': 'x', 'amount': '1.00', 'spent_on': '2026-11-10', 'paid_by_id': A['m_alice'], 'method': 'equal', 'revision': A['expense_rev']}),
    ('DELETE', f'/api/split/groups/{g}/expenses/{e}', None), ('GET', f'/api/split/groups/{g}/expenses/{e}/receipt', None),
    ('POST', f'/api/split/groups/{g}/invites', {'member_id': A['m_dave']}), ('POST', f'/api/split/groups/{g}/members', {'name': 'Bob'}),
    ('POST', f"/api/split/groups/{g}/members/{A['m_carol']}/disconnect", None), ('POST', f'/api/split/groups/{g}/notifications/clear', None),
    ('POST', f'/api/split/groups/{g}/settlements', {'from_member_id': A['m_dave'], 'to_member_id': A['m_alice'], 'amount': '1.00', 'settled_on': '2026-11-11'}),
    ('DELETE', f"/api/split/groups/{g}/settlements/{A['settlement']}", None),
    ('GET', f"/api/receipts/{A['receipt']}/file", None), ('PATCH', f"/api/receipts/{A['receipt']}/items", {'items': [{'name': 'pwned'}]}),
    ('POST', f"/api/receipts/{A['receipt']}/rescan", None), ('DELETE', f"/api/receipts/{A['receipt']}", None),
    ('PATCH', f"/api/vault/receipts/{A['receipt']}", {'folder': 'pwned'}), ('GET', f"/api/vault/documents/{A['doc']}/file", None),
    ('PATCH', f"/api/vault/documents/{A['doc']}", {'title': 'pwned'}), ('DELETE', f"/api/vault/documents/{A['doc']}", None),
    ('POST', f"/api/plaid/connections/{A['plaid']}/sync", None), ('DELETE', f"/api/plaid/connections/{A['plaid']}", None),
    ('PATCH', f"/api/plaid/accounts/{A['plaid_account']}", {'include_in_totals': False}),
    ('PATCH', f"/api/plaid/transactions/{A['plaid_tx']}", {'category': 'pwned', 'hidden': True}),
]
for method, path, body in attacks:
    expect_denied('Phase A: Bob uses Alice ID', 'bob', method, path, **({'json': body} if body is not None else {}))
for method, path, body in attacks:  # anonymous must always get 401/403
    expect_denied('Phase A: no login', None, method, path, **({'json': body} if body is not None else {}))
changed = diff(before, fingerprint())
print('Phase A tables changed by attacks:', changed or 'none')
if changed:
    findings.append(('Phase A: database changed', ', '.join(changed), '-', 'attack requests modified data'))

# Bob's list/search endpoints must not contain Alice data.
leak_markers = ('Alice', 'AliceSecretCategory', 'ALIC')
for path in ['/api/accounts', '/api/transactions', '/api/transactions?limit=1000', '/api/transfers', '/api/summary',
             '/api/analytics/categories', '/api/analytics/monthly?year=2026', '/api/planning/budgets?month=2026-11',
             '/api/planning/budgets/settings', '/api/planning/goals', '/api/planning/investments', '/api/manual-subscriptions',
             '/api/subscriptions', '/api/reimbursements', '/api/split/groups', '/api/receipts', '/api/receipts/search?q=Alice',
             '/api/receipts/matches?amount=42.00&purchase_date=2026-11-10', '/api/vault?q=Alice', '/api/vault',
             '/api/plaid/connections', '/api/plaid/transactions', '/api/account-lifecycle/archived',
             '/api/planning/investments/market-prices']:
    status, body = call('bob', 'GET', path)
    text = json.dumps(body)
    if any(m in text for m in leak_markers) or (path.endswith('archived') and str(A['acct2']) in text):
        findings.append(('Bob list leaks Alice data', path, status, text[:200])); print('FAIL  leak', path, text[:160])
    else:
        passes += 1

# ------------------------------------------------------------------ Phase B: Bob references Alice's records
before = fingerprint()
bob_acct = ok('bob', 'POST', '/api/accounts', json={'name': 'Bob checking', 'account_type': 'checking', 'opening_balance': '10'})['id']
bob_group = ok('bob', 'POST', '/api/split/groups', json={'name': 'Bob group', 'your_name': 'Bob', 'people': ['Eve']})
bob_member = bob_group['members'][0]['id']
refs = [
    ('POST', '/api/transactions', {'json': {'kind': 'expense', 'amount': '1', 'category': 'x', 'transaction_date': '2026-11-10', 'account_id': A['acct']}}),
    ('POST', '/api/transfers', {'json': {'source_account_id': A['acct'], 'destination_account_id': bob_acct, 'amount': '1', 'transfer_date': '2026-11-10'}}),
    ('POST', '/api/transfers', {'json': {'source_account_id': bob_acct, 'destination_account_id': A['acct'], 'amount': '1', 'transfer_date': '2026-11-10'}}),
    ('PUT', '/api/planning/budgets/settings', {'json': {'selection_mode': 'selected', 'selected_account_ids': [A['acct']]}}),
    ('POST', '/api/reimbursements', {'json': {'title': 'xx', 'counterparty': 'xx', 'amount': '1', 'expense_date': '2026-11-01', 'receipt_id': A['receipt']}}),
    ('POST', '/api/reimbursements', {'json': {'title': 'xx', 'counterparty': 'xx', 'amount': '1', 'expense_date': '2026-11-01', 'vault_document_id': A['doc']}}),
    ('POST', '/api/reimbursements', {'json': {'title': 'xx', 'counterparty': 'xx', 'amount': '1', 'expense_date': '2026-11-01', 'split_expense_id': A['expense']}}),
    ('POST', f"/api/split/groups/{bob_group['id']}/expenses", {'json': {'title': 'x', 'amount': '42.00', 'spent_on': '2026-11-10', 'paid_by_id': bob_member, 'method': 'equal', 'receipt_id': A['receipt']}}),
    ('POST', f"/api/split/groups/{bob_group['id']}/expenses", {'json': {'title': 'x', 'amount': '1.00', 'spent_on': '2026-11-10', 'paid_by_id': A['m_alice'], 'method': 'equal'}}),
    ('POST', f"/api/split/groups/{bob_group['id']}/settlements", {'json': {'from_member_id': A['m_dave'], 'to_member_id': bob_member, 'amount': '1.00', 'settled_on': '2026-11-11'}}),
    ('POST', f"/api/split/groups/{bob_group['id']}/invites", {'json': {'member_id': A['m_dave']}}),
    ('POST', '/api/imports/preview', {'data': {'account_id': str(A['acct'])}, 'files': {'file': ('s.csv', b'Date,Description,Amount\n2026-11-01,X,-1.00\n', 'text/csv')}}),
    ('POST', '/api/receipts', {'data': {'data': json.dumps({'sha256': sha, 'merchant': 'Bob', 'purchase_date': '2026-11-10', 'total': '42.00', 'category': 'x', 'transaction_id': A['tx']})}, 'files': {'file': ('r.png', image, 'image/png')}}),
]
for method, path, kw in refs:
    expect_denied('Phase B: Bob references Alice record', 'bob', method, path, **kw)
after = fingerprint()
unexpected = [t for t in diff(before, after) if t not in {'accounts', 'split_groups', 'split_members', 'split_activity', 'split_activity_events', 'split_group_activity'}]
print('Phase B tables changed (besides Bob setup):', unexpected or 'none')

# ------------------------------------------------------------------ Split: invited member (Carol) vs owner-only actions
carol_view = call('carol', 'GET', f'/api/split/groups/{g}')
print('Carol (joined member) can view group:', carol_view[0])
member_actions = [
    ('DELETE', f'/api/split/groups/{g}', None), ('PATCH', f'/api/split/groups/{g}', {'name': 'carol renamed'}),
    ('POST', f'/api/split/groups/{g}/invites', {'member_id': A['m_dave']}),
    ('POST', f"/api/split/groups/{g}/members/{A['m_alice']}/disconnect", None),
]
carol_results = {f'{m} {p}': call('carol', m, p, **({'json': b} if b is not None else {}))[0] for m, p, b in member_actions}
print('Carol (member) on owner-type actions:', carol_results)

print(f'\nisolation checks passed: {passes}, failed: {len(findings)}')
json.dump({'findings': findings, 'passes': passes, 'carol': carol_results, 'fixtures': A},
          open('isolation_result.json', 'w'), indent=1, default=str)
