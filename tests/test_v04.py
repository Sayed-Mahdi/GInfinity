"""Updated v0.4 isolation regression suite using Clerk identities (no network)."""
from datetime import date
from decimal import Decimal
from sqlalchemy import create_engine, event, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool
from fastapi.testclient import TestClient
import pytest
from fastapi import HTTPException

from backend import auth
from backend.auth import get_db
from backend.models import Base, Transaction
from backend.account_models import Account, AccountTransfer
from backend.user_models import User, AuthSession
from backend.postgres_app import app


@pytest.fixture
def fixture_app(monkeypatch):
    engine = create_engine('sqlite+pysqlite://', connect_args={'check_same_thread': False}, poolclass=StaticPool)
    @event.listens_for(engine, 'connect')
    def enforce_foreign_keys(connection, _):
        connection.execute('PRAGMA foreign_keys=ON')
    Base.metadata.create_all(engine)
    def override():
        with Session(engine) as db:
            yield db
    app.dependency_overrides[get_db] = override
    def verify(token):
        if token not in ('test-token-a', 'test-token-b'):
            raise HTTPException(401, 'Invalid or expired Clerk session')
        return {'sub': 'user_' + token[-1]}
    monkeypatch.setattr(auth, 'verify_clerk_token', verify)
    monkeypatch.setattr(auth, 'fetch_clerk_profile', lambda cid: (cid+'@example.com', 'Clerk User '+cid[-1]))
    try:
        with TestClient(app, headers={'X-GInfinity-Intent': '1'}) as a, TestClient(app, headers={'X-GInfinity-Intent': '1'}) as b:
            yield a, b, engine
    finally:
        app.dependency_overrides.clear()
        Base.metadata.drop_all(engine)
        engine.dispose()


def bearer(token):
    return {'Authorization': f'Bearer {token}'}


def transaction(account_id=None, amount='12.00'):
    return {'kind': 'expense', 'amount': amount, 'category': 'Coffee',
            'description': 'Test', 'transaction_date': '2026-10-20', 'account_id': account_id}


def account(name):
    return {'name': name, 'account_type': 'checking', 'currency': 'USD', 'opening_balance': '100.00'}


def test_clerk_authenticated_provisioning_and_legacy_routes_disabled(fixture_app):
    a, b, _ = fixture_app
    assert a.get('/api/accounts').status_code == 401
    assert a.get('/api/summary', headers=bearer('fake')).status_code == 401
    assert a.post('/api/auth/signup', json={'email':'a@example.com'}).status_code == 404
    assert a.post('/api/auth/login', json={'email':'a@example.com'}).status_code == 404
    assert a.post('/api/auth/logout').status_code == 404
    user = a.get('/api/auth/me', headers=bearer('test-token-a'))
    assert user.status_code == 200, user.text
    assert user.json()['email'] == 'user_a@example.com'
    assert b.get('/api/auth/me', headers=bearer('test-token-b')).json()['email'] == 'user_b@example.com'


def test_financial_isolation_on_every_route(fixture_app):
    a, b, _ = fixture_app
    h1, h2 = bearer('test-token-a'), bearer('test-token-b')
    a_account = a.post('/api/accounts', headers=h1, json=account('One Checking'))
    b_account = b.post('/api/accounts', headers=h2, json=account('Two Checking'))
    assert a_account.status_code == b_account.status_code == 201
    aid, bid = a_account.json()['id'], b_account.json()['id']
    tx = a.post('/api/transactions', headers=h1, json=transaction(aid))
    assert tx.status_code == 201
    tid = tx.json()['id']
    assert b.get(f'/api/transactions/{tid}', headers=h2).status_code == 404
    assert b.put(f'/api/transactions/{tid}', headers=h2, json=transaction(bid)).status_code == 404
    assert b.delete(f'/api/transactions/{tid}', headers=h2).status_code == 404
    assert b.get(f'/api/accounts/{aid}', headers=h2).status_code == 404
    assert b.post('/api/transactions', headers=h2, json=transaction(aid)).status_code == 422
    assert b.get('/api/transactions', headers=h2).json() == []
    assert b.get('/api/analytics/categories?month=2026-10', headers=h2).json()['categories'] == []
    assert b.get('/api/summary?month=2026-10', headers=h2).json()['total_expenses'] == '0.00'
    assert len(a.get('/api/transactions?month=2026-10', headers=h1).json()) == 1


def test_transfers_and_balances_are_scoped(fixture_app):
    a, b, _ = fixture_app
    h1, h2 = bearer('test-token-a'), bearer('test-token-b')
    x = a.post('/api/accounts', headers=h1, json=account('Checking')).json()['id']
    y = a.post('/api/accounts', headers=h1, json=account('Savings')).json()['id']
    z = b.post('/api/accounts', headers=h2, json=account('Private')).json()['id']
    assert a.post('/api/transfers', headers=h1, json={'source_account_id':x,'destination_account_id':z,
        'amount':'20.00','transfer_date':'2026-10-20'}).status_code == 422
    assert a.post('/api/transfers', headers=h1, json={'source_account_id':x,'destination_account_id':y,
        'amount':'20.00','transfer_date':'2026-10-20'}).status_code == 201
    assert len(a.get('/api/transfers', headers=h1).json()) == 1
    assert b.get('/api/transfers', headers=h2).json() == []
    balances = {r['name']:r['balance'] for r in a.get('/api/accounts', headers=h1).json()}
    assert balances == {'Checking':'80.00', 'Savings':'120.00'}


def test_write_intent_still_required(fixture_app):
    a, _, _ = fixture_app
    result = a.post('/api/accounts', headers={**bearer('test-token-a'),'X-GInfinity-Intent':'0'}, json=account('No CSRF'))
    assert result.status_code == 403


def test_db_cross_user_constraints(fixture_app):
    a, b, engine = fixture_app
    h1, h2 = bearer('test-token-a'), bearer('test-token-b')
    ua=a.get('/api/auth/me', headers=h1).json()['id']
    ub=b.get('/api/auth/me', headers=h2).json()['id']
    aid=a.post('/api/accounts', headers=h1, json=account('A')).json()['id']
    from sqlalchemy.exc import IntegrityError
    with Session(engine) as db:
        bad=Transaction(user_id=ub, account_id=aid, kind='expense', amount=Decimal('1.00'), category='Wrong owner', transaction_date=date(2026,10,20))
        db.add(bad)
        assert ua != ub
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()
