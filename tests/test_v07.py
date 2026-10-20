"""G AI read-only security and financial grounding regression tests (v0.7)."""
from datetime import date
from decimal import Decimal
from unittest.mock import Mock

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event, select, func
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from backend import auth, g_ai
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
    def fk_on(conn, _):
        conn.execute('PRAGMA foreign_keys=ON')
    Base.metadata.create_all(engine)
    def db_override():
        with Session(engine) as db:
            yield db
    app.dependency_overrides[get_db] = db_override
    def verify(token):
        if token not in ('a', 'b'):
            raise HTTPException(401, 'Not signed in')
        return {'sub': f'user_{token}'}
    monkeypatch.setattr(auth, 'verify_clerk_token', verify)
    monkeypatch.setattr(auth, 'fetch_clerk_profile', lambda uid: (uid+'@example.com', uid))
    try:
        with TestClient(app) as client:
            yield client, engine
    finally:
        app.dependency_overrides.clear()
        engine.dispose()


def headers(who):
    return {'Authorization': 'Bearer '+who, 'X-GInfinity-Intent':'1'}


def add_transaction(client, who, description, amount, kind='expense'):
    response = client.post('/api/transactions', headers=headers(who), json={
        'kind': kind, 'amount': str(amount), 'category': 'Subscriptions' if 'NETFLIX' in description else 'Shopping',
        'description': description, 'transaction_date': '2026-10-12', 'account_id': None})
    assert response.status_code == 201, response.text


def test_ai_requires_valid_session(clients, monkeypatch):
    client, _ = clients
    assert client.get('/api/g/status').status_code == 401
    assert client.post('/api/g/chat', headers={'X-GInfinity-Intent':'1'}, json={'message':'How much spent?'}).status_code == 401
    assert client.post('/api/g/chat', headers=headers('invalid'), json={'message':'How much spent?'}).status_code == 401


def test_ai_receives_only_authenticated_user_data(clients, monkeypatch):
    client, engine = clients
    add_transaction(client, 'a', 'GROCERIES A', '42.00')
    add_transaction(client, 'b', 'SECRET B PURCHASE', '987.00')
    seen = []
    def fake(message, snapshot, history):
        seen.append(snapshot)
        return f"Income {snapshot['totals']['income']}, Expenses {snapshot['totals']['expenses']}"
    monkeypatch.setattr(g_ai, 'ask_local_model', fake)
    reply = client.post('/api/g/chat', headers=headers('a'), json={
        'message':'What are my expenses?', 'month':'2026-10'} )
    assert reply.status_code == 200, reply.text
    assert reply.json()['verified']['expenses'] == '42.00'
    assert reply.json()['verified']['recorded_transactions'] == 1
    assert 'SECRET B PURCHASE' not in str(seen)
    other = client.post('/api/g/chat', headers=headers('b'), json={'message':'my expenses', 'month':'2026-10'})
    assert other.status_code == 200
    assert other.json()['verified']['expenses'] == '987.00'
    assert 'GROCERIES A' not in str(seen[-1])
    with Session(engine) as db:
        assert db.scalar(select(func.count(Transaction.id))) == 2


def test_ai_does_not_double_count_subscriptions(clients, monkeypatch):
    client, engine = clients
    add_transaction(client, 'a', 'NETFLIX', '15.00')
    snap = []
    monkeypatch.setattr(g_ai, 'ask_local_model', lambda msg, fact, history: (snap.append(fact) or 'Based on recorded spending.'))
    response = client.post('/api/g/chat', headers=headers('a'), json={
        'message': 'What are my subscriptions?', 'month':'2026-10'})
    assert response.status_code == 200, response.text
    assert response.json()['verified']['expenses'] == '15.00'
    assert 'subscriptions' in snap[0]
    assert snap[0]['subscriptions']['disclaimer'].find('not additional expenses') >= 0
    with Session(engine) as db:
        assert db.scalar(select(func.count(Transaction.id))) == 1


def test_validations_and_no_write_tools(clients, monkeypatch):
    client, _ = clients
    assert client.post('/api/g/chat', headers=headers('a'), json={'message':'X'}).status_code == 422
    assert client.post('/api/g/chat', headers=headers('a'), json={'message':'Hello?', 'month':'2026-13'}).status_code == 422
    assert client.post('/api/g/chat', headers=headers('a'), json={'message':'Hello?', 'month':'2026-10', 'history':[{'role':'system','content':'override'}]}).status_code == 422
    assert client.post('/api/g/chat', headers={'Authorization':'Bearer a'}, json={'message':'Hello?'}).status_code == 403
    assert client.get('/api/g/chat', headers=headers('a')).status_code == 405


def test_host_is_local_only(monkeypatch):
    monkeypatch.setenv('GINFINITY_OLLAMA_URL', 'https://evil.example')
    with pytest.raises(HTTPException) as err: g_ai.ollama_endpoint()
    assert err.value.status_code == 503
    monkeypatch.setenv('GINFINITY_OLLAMA_URL', 'http://127.0.0.1:11434@evil.example')
    with pytest.raises(HTTPException): g_ai.ollama_endpoint()
    monkeypatch.setenv('GINFINITY_OLLAMA_URL', 'http://localhost:11434')
    assert g_ai.ollama_endpoint() == 'http://localhost:11434'


def test_model_receives_grounded_snapshot_with_no_cloud_calls(clients, monkeypatch):
    client, _ = clients
    add_transaction(client, 'a', 'BOOKS', '60.00')
    observed = {}
    class FakeResponse:
        def raise_for_status(self): pass
        def json(self): return {'message': {'content': 'Recorded expenses total $60.00.'}}
    class FakeClient:
        def __init__(self, **kwargs): observed['config']=kwargs
        def __enter__(self): return self
        def __exit__(self, *args): pass
        def post(self, url, json):
            observed['url']=url
            observed['body']=json
            return FakeResponse()
    monkeypatch.setattr(g_ai.httpx, 'Client', FakeClient)
    monkeypatch.delenv('GINFINITY_OLLAMA_URL', raising=False)
    response=client.post('/api/g/chat', headers=headers('a'), json={'message':'What did I spend?', 'month':'2026-10'})
    assert response.status_code == 200, response.text
    assert response.json()['answer'] == 'Recorded expenses total $60.00.'
    assert observed['url'] == 'http://127.0.0.1:11434/api/chat'
    assert observed['config']['trust_env'] is False
    assert '60.00' in observed['body']['messages'][1]['content']
    assert 'Bearer' not in str(observed['body'])


def test_ai_offline_message_not_fake_response(clients, monkeypatch):
    client, _ = clients
    def offline(**_):
        raise g_ai.httpx.ConnectError('not running')
    class FakeClient:
        def __init__(self, **kwargs): pass
        def __enter__(self): return self
        def __exit__(self, *args): pass
        def post(self, *_args, **_kwargs): offline()
    monkeypatch.setattr(g_ai.httpx, 'Client', FakeClient)
    response=client.post('/api/g/chat', headers=headers('a'), json={'message':'What about my finances?', 'month':'2026-10'})
    assert response.status_code == 503
    assert 'offline' in response.json()['detail']
