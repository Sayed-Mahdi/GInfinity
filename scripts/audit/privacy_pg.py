"""AUDIT: export + account deletion on live PostgreSQL (test data only; see README).

PostgreSQL checks RESTRICT foreign keys at a different point than SQLite, so the deletion purge
order must be proven here, not only in the in-memory pytest suite.
"""
import hashlib, io, json, os, struct, zipfile, zlib
import httpx, psycopg

API = os.environ.get('AUDIT_API', 'http://127.0.0.1:8003')
DB = os.environ.get('AUDIT_DB_DSN', 'host=127.0.0.1 dbname=ginfinity_v2_dev user=ginfinity')  # throwaway test database only
results = []


def call(who, method, path, **kw):
    r = httpx.request(method, API + path, headers={'Authorization': f'Bearer user_{who}', 'X-GInfinity-Intent': '1'}, timeout=60, **kw)
    try:
        return r.status_code, r.json()
    except ValueError:
        return r.status_code, r.content


def ok(who, method, path, **kw):
    s, b = call(who, method, path, **kw)
    assert s < 300, (method, path, s, str(b)[:300])
    return b


def record(name, passed, detail=''):
    results.append(passed)
    print(f"{'PASS' if passed else 'FAIL'}  {name}{'  — ' + detail if detail else ''}")


def png(seed):
    def chunk(kind, data):
        return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data) & 0xffffffff)
    return (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', 1, 1, 8, 2, 0, 0, 0))
            + chunk(b'IDAT', zlib.compress(bytes([0, seed, seed, seed]))) + chunk(b'IEND', b''))


def sql(q, *args):
    with psycopg.connect(DB) as conn:
        return conn.execute(q, args or None).fetchall()


for who in ('pgalice', 'pgbob'):
    ok(who, 'GET', '/api/auth/me')
acct = ok('pgalice', 'POST', '/api/accounts', json={'name': 'PG Alice checking', 'account_type': 'checking', 'opening_balance': '100'})['id']
acct2 = ok('pgalice', 'POST', '/api/accounts', json={'name': 'PG Alice savings', 'account_type': 'savings', 'opening_balance': '0'})['id']
tx = ok('pgalice', 'POST', '/api/transactions', json={'kind': 'expense', 'amount': '12.00', 'category': 'Coffee', 'transaction_date': '2026-11-10', 'account_id': acct})['id']
ok('pgalice', 'POST', '/api/transfers', json={'source_account_id': acct, 'destination_account_id': acct2, 'amount': '5', 'transfer_date': '2026-11-11'})
csv = b'Date,Description,Amount\n2026-11-03,PG IMPORT ROW,-4.50\n'
pv = ok('pgalice', 'POST', '/api/imports/preview', data={'account_id': str(acct)}, files={'file': ('s.csv', csv, 'text/csv')})
ok('pgalice', 'POST', '/api/imports/commit', data={'account_id': str(acct), 'sha256': pv['sha256'], 'selected': '[0]'}, files={'file': ('s.csv', csv, 'text/csv')})
goal = ok('pgalice', 'POST', '/api/planning/goals', json={'title': 'Trip', 'target_amount': '500'})['id']
ok('pgalice', 'POST', f'/api/planning/goals/{goal}/entries', json={'kind': 'deposit', 'amount': '20', 'entry_date': '2026-11-10'})
asset = ok('pgalice', 'POST', '/api/planning/investments/assets', json={'symbol': 'PGAL', 'name': 'PG Alice Co'})['assets'][0]['id']
ok('pgalice', 'POST', f'/api/planning/investments/assets/{asset}/trades', json={'side': 'buy', 'quantity': '1', 'unit_price': '10', 'traded_on': '2026-11-01'})
claim = ok('pgalice', 'POST', '/api/reimbursements', json={'title': 'Hotel', 'counterparty': 'Acme', 'amount': '100', 'expense_date': '2026-11-01'})['id']
ok('pgalice', 'POST', f'/api/reimbursements/{claim}/payments', json={'amount': '10', 'paid_on': '2026-11-02'})
image = png(5)
ok('pgalice', 'POST', '/api/receipts', data={'data': json.dumps({'sha256': hashlib.sha256(image).hexdigest(), 'merchant': 'PG Cafe', 'purchase_date': '2026-11-10',
   'total': '12.00', 'category': 'Coffee', 'transaction_id': tx})}, files={'file': ('r.png', image, 'image/png')})
ok('pgalice', 'POST', '/api/vault/documents', data={'title': 'PG warranty'}, files={'file': ('w.png', png(6), 'image/png')})
shared = ok('pgalice', 'POST', '/api/split/groups', json={'name': 'PG shared', 'your_name': 'PGAlice', 'people': ['PGBob']})
m = {x['name']: x['id'] for x in shared['members']}
invite = ok('pgalice', 'POST', f"/api/split/groups/{shared['id']}/invites", json={'member_id': m['PGBob']})
ok('pgbob', 'POST', '/api/split/join', json={'code': invite['code']})
ok('pgalice', 'POST', f"/api/split/groups/{shared['id']}/expenses", json={'title': 'Hotel', 'amount': '100.00', 'spent_on': '2026-11-01', 'paid_by_id': m['PGAlice'], 'method': 'equal'})
ok('pgalice', 'POST', f"/api/split/groups/{shared['id']}/settlements", json={'from_member_id': m['PGBob'], 'to_member_id': m['PGAlice'], 'amount': '10.00', 'settled_on': '2026-11-02'})
ok('pgalice', 'POST', f"/api/split/groups/{shared['id']}/chat", json={'body': 'PGAlice says hi'})
solo = ok('pgalice', 'POST', '/api/split/groups', json={'name': 'PG solo', 'your_name': 'PGAlice', 'people': ['Offline']})
sm = {x['name']: x['id'] for x in solo['members']}
ok('pgalice', 'POST', f"/api/split/groups/{solo['id']}/expenses", json={'title': 'Snacks', 'amount': '9.00', 'spent_on': '2026-11-01', 'paid_by_id': sm['PGAlice'], 'method': 'equal'})
ok('pgalice', 'POST', f"/api/split/groups/{solo['id']}/settlements", json={'from_member_id': sm['Offline'], 'to_member_id': sm['PGAlice'], 'amount': '1.00', 'settled_on': '2026-11-02'})
bob_before = ok('pgbob', 'GET', f"/api/split/groups/{shared['id']}")
alice = sql("SELECT id FROM users WHERE clerk_user_id='user_pgalice'")[0][0]

s, body = call('pgalice', 'GET', '/api/me/export')
names = zipfile.ZipFile(io.BytesIO(body)).namelist() if s == 200 else []
record('Export on PostgreSQL returns a complete ZIP', s == 200 and 'data/import_receipts.json' in names and any(n.startswith('files/receipts/') for n in names), f'{len(names)} entries')

s, body = call('pgalice', 'DELETE', '/api/me', json={'confirmation': 'DELETE MY ACCOUNT', 'email': 'user_pgalice@example.test'})
record('Deletion on PostgreSQL succeeds', s == 200, str(body)[:200])
leftovers = []
for table, column in sql("""SELECT conrelid::regclass::text, a.attname FROM pg_constraint c
        JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
        WHERE contype = 'f' AND confrelid = 'users'::regclass"""):
    n = sql(f'SELECT COUNT(*) FROM {table} WHERE {column} = %s', alice)[0][0]
    if n:
        leftovers.append(f'{table}.{column}={n}')
record('No row anywhere still references the deleted user', not leftovers, ', '.join(leftovers) or 'none')
record('Unshared group (with expenses and a settlement) is gone', sql('SELECT COUNT(*) FROM split_groups WHERE id = %s', solo['id'])[0][0] == 0)
after = ok('pgbob', 'GET', f"/api/split/groups/{shared['id']}")
record('Shared group passes to the other member with identical balances',
       after['is_owner'] and [x['balance'] for x in after['members']] == [x['balance'] for x in bob_before['members']],
       str([(x['name'], x['balance']) for x in after['members']]))
record('Leaving member shown as "Former member"', [x['name'] for x in after['members']].count('Former member') == 1)
record('Their chat message is removed', sql("SELECT COUNT(*) FROM split_chat_messages WHERE body = 'PGAlice says hi'")[0][0] == 0)
record('Anonymized audit event recorded', sql("SELECT COUNT(*) FROM control_audit_events WHERE action = 'user.self_delete' AND target_id = %s", str(alice))[0][0] == 1)
print(f'\n{sum(results)}/{len(results)} privacy checks passed')
