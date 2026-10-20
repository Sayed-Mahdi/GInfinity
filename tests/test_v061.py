"""v0.6.1: subscription insights cannot post a second expense.

This is an API-level regression test (CSV import -> transaction ledger ->
subscription analysis -> decisions -> repeat import).  Real bank-sync
cross-source reconciliation is separate, future work.
"""
from datetime import date, timedelta
from io import BytesIO
import json

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event, func, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from backend import auth
from backend.auth import get_db
from backend.account_models import Account  # noqa: F401
from backend.import_models import ImportReceipt  # noqa: F401
from backend.subscription_models import SubscriptionDecision  # noqa: F401
from backend.models import Base, Transaction
from backend.postgres_app import app


@pytest.fixture
def clients(monkeypatch):
    engine = create_engine('sqlite+pysqlite://', connect_args={'check_same_thread': False}, poolclass=StaticPool)
    @event.listens_for(engine, 'connect')
    def enable_foreign_keys(con, _):
        con.execute('PRAGMA foreign_keys=ON')

    Base.metadata.create_all(engine)

    def get_test_db():
        with Session(engine) as db:
            yield db

    app.dependency_overrides[get_db] = get_test_db

    def verify(token):
        if token not in ('alice', 'bob'):
            raise HTTPException(401, 'Not signed in')
        return {'sub': 'user_' + token}

    monkeypatch.setattr(auth, 'verify_clerk_token', verify)
    monkeypatch.setattr(auth, 'fetch_clerk_profile', lambda uid: (uid + '@example.com', uid))

    try:
        with (TestClient(app, headers={'X-GInfinity-Intent': '1'}) as alice,
              TestClient(app, headers={'X-GInfinity-Intent': '1'}) as bob):
            yield alice, bob, engine
    finally:
        app.dependency_overrides.clear()
        engine.dispose()


def headers(user):
    return {'Authorization': f'Bearer {user}'}


def account(client, user):
    response = client.post('/api/accounts', headers=headers(user), json={
        'name': 'Testing Checking', 'account_type': 'checking',
        'currency': 'USD', 'opening_balance': '0.00',
    })
    assert response.status_code == 201, response.text
    return response.json()['id']


def sample_csv():
    # All rows are dated in the past, so this test doesn't depend on
    # the particular month in which the test suite is executed.
    today = date.today()
    transactions = [(70, 'NETFLIX.COM', '-12.99'),
                    (40, 'NETFLIX.COM', '-14.99'),
                    (10, 'NETFLIX.COM', '-14.99'),
                    (8, 'Groceries', '-30.00')]
    lines = ['Date,Description,Amount']
    for days, merchant, amount in transactions:
        lines.append(f'{(today - timedelta(days=days)).isoformat()},{merchant},{amount}')
    return ('\n'.join(lines) + '\n').encode()


def csv_post(client, user, path, filebytes, **fields):
    return client.post(path, headers=headers(user), data=fields,
                       files={'file': ('history.csv', BytesIO(filebytes), 'text/csv')})


def summary(client, user):
    response = client.get('/api/summary', headers=headers(user))
    assert response.status_code == 200, response.text
    return response.json()


def subscriptions(client, user):
    response = client.get('/api/subscriptions', headers=headers(user))
    assert response.status_code == 200, response.text
    return response.json()


def test_subscription_views_reviews_and_repeat_csv_do_not_double_count(clients):
    alice, bob, engine = clients
    aid = account(alice, 'alice')
    data = sample_csv()
    preview = csv_post(alice, 'alice', '/api/imports/preview', data,
                       account_id=str(aid), sign='positive_income')
    assert preview.status_code == 200, preview.text
    result = preview.json()
    assert result['eligible'] == 4
    first = csv_post(alice, 'alice', '/api/imports/commit', data,
                     account_id=str(aid), sign='positive_income',
                     sha256=result['sha256'], selected=json.dumps([0, 1, 2, 3]),
                     categories='{}')
    assert first.status_code == 200, first.text
    assert first.json()['imported'] == 4
    original = summary(alice, 'alice')
    assert original['total_expenses'] == '72.97'
    assert original['total_income'] == '0.00'

    reported = subscriptions(alice, 'alice')
    assert reported['summary']['likely_active'] == 1
    assert reported['summary']['monthly_estimate'] == '14.99'
    assert reported['summary']['annualized_estimate'] == '179.88'
    assert reported['items'][0]['merchant'] == 'Netflix'
    assert summary(alice, 'alice') == original

    # Confirming, ignoring and resetting a candidate only updates review
    # decisions; it must not create, update or remove expense transactions.
    key = reported['items'][0]['key']
    for action in ('confirm', 'ignore', 'reset'):
        changed = alice.put('/api/subscriptions/' + key,
                            json={'action': action}, headers=headers('alice'))
        assert changed.status_code == 200, changed.text
        assert summary(alice, 'alice') == original
    assert subscriptions(alice, 'alice')['summary']['monthly_estimate'] == '14.99'

    # Reimporting the *same* CSV to the *same* account is idempotent.
    repeated = csv_post(alice, 'alice', '/api/imports/preview', data,
                        account_id=str(aid), sign='positive_income')
    assert repeated.status_code == 200
    assert repeated.json()['duplicates'] == 4
    assert repeated.json()['eligible'] == 0
    reimport = csv_post(alice, 'alice', '/api/imports/commit', data,
                        account_id=str(aid), sign='positive_income',
                        sha256=result['sha256'], selected=json.dumps([0, 1, 2, 3]),
                        categories='{}')
    assert reimport.status_code == 200, reimport.text
    assert reimport.json()['imported'] == 0
    assert reimport.json()['duplicate_skipped'] == 4
    assert summary(alice, 'alice') == original

    with Session(engine) as db:
        assert db.scalar(select(func.count()).select_from(Transaction)) == 4
        assert db.scalar(select(func.count()).select_from(ImportReceipt)) == 4

    # Other people's view stays independent.
    assert summary(bob, 'bob')['total_expenses'] == '0.00'
    assert subscriptions(bob, 'bob')['items'] == []


def test_reading_subscriptions_does_not_create_transactions_for_new_user(clients):
    alice, _, engine = clients
    initial = summary(alice, 'alice')
    assert subscriptions(alice, 'alice')['summary']['monthly_estimate'] == '0.00'
    assert subscriptions(alice, 'alice')['items'] == []
    assert summary(alice, 'alice') == initial
    with Session(engine) as db:
        assert db.scalar(select(func.count()).select_from(Transaction)) == 0
