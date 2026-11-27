"""Customer data export (ADM-02) and self-service deletion (ADM-01, INT-06)."""
import hashlib
import io
import json
import struct
import zipfile
import zlib

from sqlalchemy import text
from sqlalchemy.orm import Session

from backend import account_privacy
from backend.models import Base
from backend.user_models import User
from test_audit_2026_11 import create_control_tables
from test_v04 import account, bearer, fixture_app  # noqa: F401  (pytest fixture reuse)

A, B = bearer('test-token-a'), bearer('test-token-b')


def png(seed):
    def chunk(kind, data):
        return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data) & 0xffffffff)
    return (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', 1, 1, 8, 2, 0, 0, 0))
            + chunk(b'IDAT', zlib.compress(bytes([0, seed, seed, seed]))) + chunk(b'IEND', b''))


def uid_of(engine, clerk):
    with Session(engine) as db:
        return db.query(User).filter(User.clerk_user_id == clerk).one().id


def seed_alice_and_bob(client, engine):
    """Alice has data everywhere; Bob shares one of Alice's groups and owns one Alice joined."""
    a, b = client
    assert a.get('/api/accounts', headers=A).status_code == 200 and b.get('/api/accounts', headers=B).status_code == 200
    ids = {}
    acct = a.post('/api/accounts', headers=A, json=account('Alice checking')).json()['id']
    acct2 = a.post('/api/accounts', headers=A, json=account('Alice savings')).json()['id']
    tx = a.post('/api/transactions', headers=A, json={'kind': 'expense', 'amount': '12.00', 'category': 'Coffee',
                                                      'transaction_date': '2026-11-10', 'account_id': acct}).json()['id']
    a.post('/api/transfers', headers=A, json={'source_account_id': acct, 'destination_account_id': acct2, 'amount': '5', 'transfer_date': '2026-11-11'})
    a.post('/api/planning/budgets', headers=A, json={'month': '2026-11', 'category': 'Coffee', 'limit_amount': '50'})
    goal = a.post('/api/planning/goals', headers=A, json={'title': 'Trip', 'target_amount': '500'}).json()['id']
    a.post(f'/api/planning/goals/{goal}/entries', headers=A, json={'kind': 'deposit', 'amount': '20', 'entry_date': '2026-11-10'})
    asset = a.post('/api/planning/investments/assets', headers=A, json={'symbol': 'ALIC', 'name': 'Alice Co'}).json()['assets'][0]['id']
    a.post(f'/api/planning/investments/assets/{asset}/trades', headers=A, json={'side': 'buy', 'quantity': '1', 'unit_price': '10', 'traded_on': '2026-11-01'})
    a.post('/api/manual-subscriptions', headers=A, json={'name': 'Alice stream', 'amount': '9.99'})
    claim = a.post('/api/reimbursements', headers=A, json={'title': 'Hotel', 'counterparty': 'Acme', 'amount': '100', 'expense_date': '2026-11-01'}).json()['id']
    a.post(f'/api/reimbursements/{claim}/payments', headers=A, json={'amount': '10', 'paid_on': '2026-11-02'})
    image = png(3)
    a.post('/api/receipts', headers=A, data={'data': json.dumps({'sha256': hashlib.sha256(image).hexdigest(), 'merchant': 'Alice Cafe',
           'purchase_date': '2026-11-10', 'total': '12.00', 'category': 'Coffee', 'transaction_id': tx})}, files={'file': ('r.png', image, 'image/png')})
    a.post('/api/vault/documents', headers=A, data={'title': 'Alice warranty'}, files={'file': ('w.png', png(4), 'image/png')})

    shared = a.post('/api/split/groups', headers=A, json={'name': 'Shared trip', 'your_name': 'Alice', 'people': ['Bob']}).json()
    ids['shared'] = shared['id']
    m = {x['name']: x['id'] for x in shared['members']}
    invite = a.post(f"/api/split/groups/{shared['id']}/invites", headers=A, json={'member_id': m['Bob']}).json()
    assert b.post('/api/split/join', headers=B, json={'code': invite['code']}).status_code in (200, 201)
    a.post(f"/api/split/groups/{shared['id']}/expenses", headers=A, json={'title': 'Hotel', 'amount': '100.00', 'spent_on': '2026-11-01', 'paid_by_id': m['Alice'], 'method': 'equal'})
    a.post(f"/api/split/groups/{shared['id']}/chat", headers=A, json={'body': 'Alice says hi'})
    b.post(f"/api/split/groups/{shared['id']}/chat", headers=B, json={'body': 'Bob says hi'})
    ids['solo'] = a.post('/api/split/groups', headers=A, json={'name': 'Alice solo', 'your_name': 'Alice', 'people': ['Offline friend']}).json()['id']
    bobs = b.post('/api/split/groups', headers=B, json={'name': 'Bob dinner', 'your_name': 'Bob', 'people': ['Alice']}).json()
    ids['bobs'] = bobs['id']
    bm = {x['name']: x['id'] for x in bobs['members']}
    invite = b.post(f"/api/split/groups/{bobs['id']}/invites", headers=B, json={'member_id': bm['Alice']}).json()
    assert a.post('/api/split/join', headers=A, json={'code': invite['code']}).status_code in (200, 201)
    b.post(f"/api/split/groups/{bobs['id']}/expenses", headers=B, json={'title': 'Dinner', 'amount': '40.00', 'spent_on': '2026-11-02', 'paid_by_id': bm['Bob'], 'method': 'equal'})
    b.post('/api/accounts', headers=B, json=account('Bob checking'))
    with Session(engine) as db:
        db.execute(text("INSERT INTO plaid_items (user_id, plaid_item_id, access_token_encrypted, institution_name) "
                        "VALUES (:u, 'item-alice', 'encrypted-secret', 'Alice Bank')"), {'u': uid_of(engine, 'user_a')})
        db.commit()
    return ids


def test_export_contains_my_data_and_files_but_no_secrets_or_other_users(fixture_app):
    a, b, engine = fixture_app
    create_control_tables(engine)
    seed_alice_and_bob((a, b), engine)
    response = a.get('/api/me/export', headers=A)
    assert response.status_code == 200 and response.headers['content-type'] == 'application/zip'
    archive = zipfile.ZipFile(io.BytesIO(response.content))
    names = set(archive.namelist())
    for name in ('README.txt', 'manifest.json', 'data/transactions.json', 'data/accounts.json', 'data/smart_receipts.json',
                 'data/planning_goal_entries.json', 'data/reimbursement_payments.json', 'split/split_groups.json'):
        assert name in names, name
    assert any(n.startswith('files/receipts/') for n in names) and any(n.startswith('files/vault/') for n in names)
    everything = ''.join(archive.read(n).decode('utf-8', 'ignore') for n in names if n.endswith('.json'))
    assert 'Alice checking' in everything and 'Coffee' in everything and 'Alice warranty' in everything
    assert 'Bob checking' not in everything  # Bob's private data
    assert 'Bob dinner' in everything  # a shared group Alice belongs to
    for secret in ('encrypted-secret', 'password_hash', 'token_hash', 'access_token_encrypted'):
        assert secret not in everything, secret
    groups = {g['name'] for g in json.loads(archive.read('split/split_groups.json'))}
    assert groups == {'Shared trip', 'Alice solo', 'Bob dinner'}


def test_deletion_requires_phrase_and_email_and_refuses_staff(fixture_app, monkeypatch):
    a, _, engine = fixture_app
    create_control_tables(engine)
    assert a.get('/api/accounts', headers=A).status_code == 200
    preview = a.get('/api/me/deletion-preview', headers=A).json()
    assert preview['confirmation_phrase'] == 'DELETE MY ACCOUNT' and preview['email'] == 'user_a@example.com'
    for body in ({'confirmation': 'delete', 'email': 'user_a@example.com'},
                 {'confirmation': 'DELETE MY ACCOUNT', 'email': 'someone@else.com'}):
        assert a.request('DELETE', '/api/me', headers=A, json=body).status_code == 422
    monkeypatch.setenv('GINFINITY_ADMIN_CLERK_IDS', 'user_a')
    staff = a.request('DELETE', '/api/me', headers=A, json={'confirmation': 'DELETE MY ACCOUNT', 'email': 'user_a@example.com'})
    assert staff.status_code == 409
    assert a.get('/api/accounts', headers=A).status_code == 200  # nothing was deleted


def test_deletion_erases_my_data_keeps_shared_history_and_never_touches_others(fixture_app, monkeypatch):
    a, b, engine = fixture_app
    create_control_tables(engine)
    ids = seed_alice_and_bob((a, b), engine)
    alice, bob = uid_of(engine, 'user_a'), uid_of(engine, 'user_b')
    revoked, clerk_calls = [], []
    monkeypatch.setattr(account_privacy, '_revoke_plaid', lambda db, uid: revoked.append(uid) or 1)
    monkeypatch.setattr(account_privacy, 'delete_clerk_user', lambda cid: clerk_calls.append(cid) or True)
    bob_before = {g: b.get(f'/api/split/groups/{g}', headers=B).json() for g in (ids['shared'], ids['bobs'])}

    preview = a.get('/api/me/deletion-preview', headers=A).json()
    outcomes = {g['name']: (g['outcome'], g['new_owner']) for g in preview['split_groups']}
    assert outcomes == {'Shared trip': ('transfer', 'Bob'), 'Alice solo': ('delete', None), 'Bob dinner': ('leave', None)}

    done = a.request('DELETE', '/api/me', headers=A, json={'confirmation': 'DELETE MY ACCOUNT', 'email': 'User_A@example.com'})
    assert done.status_code == 200, done.text
    assert done.json()['sign_in_deleted'] is True and revoked == [alice] and clerk_calls == ['user_a']

    with Session(engine) as db:
        # No row anywhere still points at Alice.
        leftovers = []
        for table in Base.metadata.sorted_tables:
            for column in table.columns:
                if any(fk.column.table.name == 'users' for fk in column.foreign_keys):
                    n = db.execute(text(f'SELECT COUNT(*) FROM {table.name} WHERE {column.name} = :u'), {'u': alice}).scalar_one()
                    if n:
                        leftovers.append(f'{table.name}.{column.name}={n}')
        assert leftovers == []
        assert db.execute(text('SELECT COUNT(*) FROM users WHERE id = :u'), {'u': alice}).scalar_one() == 0
        assert db.execute(text("SELECT COUNT(*) FROM split_chat_messages WHERE body = 'Alice says hi'")).scalar_one() == 0
        assert db.execute(text('SELECT COUNT(*) FROM split_groups WHERE id = :g'), {'g': ids['solo']}).scalar_one() == 0
        assert db.execute(text('SELECT user_id FROM split_groups WHERE id = :g'), {'g': ids['shared']}).scalar_one() == bob
        audit = db.execute(text("SELECT target_id, summary FROM control_audit_events WHERE action = 'user.self_delete'")).one()
        assert audit[0] == str(alice) and 'Alice' not in audit[1]

    # Bob still sees both shared groups with identical money, with Alice anonymized.
    for g in (ids['shared'], ids['bobs']):
        after = b.get(f'/api/split/groups/{g}', headers=B).json()
        before = bob_before[g]
        assert [(e['title'], e['amount'], sorted(s['amount'] for s in e['shares'])) for e in after['expenses']] == \
               [(e['title'], e['amount'], sorted(s['amount'] for s in e['shares'])) for e in before['expenses']]
        assert [m['balance'] for m in after['members']] == [m['balance'] for m in before['members']]
        names = [m['name'] for m in after['members']]
        assert 'Alice' not in names and 'Former member' in names
        assert all('Alice' not in (x.get('summary') or '') and 'Alice' not in (x.get('actor') or '') for x in after.get('activity', []))
    shared = b.get(f"/api/split/groups/{ids['shared']}", headers=B).json()
    assert shared['is_owner'] is True
    assert [m['body'] for m in b.get(f"/api/split/groups/{ids['shared']}/chat", headers=B).json()['messages']] == ['Bob says hi']
    assert [x['name'] for x in b.get('/api/accounts', headers=B).json()] == ['Bob checking']

    # Signing in again (if Clerk still had the login) starts an empty workspace.
    assert a.get('/api/accounts', headers=A).json() == []
