"""G AI v0.7.1: fast authenticated facts, no double counting, no hidden reasoning leakage."""
from datetime import date

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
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
def client(monkeypatch):
    engine = create_engine('sqlite+pysqlite://', connect_args={'check_same_thread': False}, poolclass=StaticPool)
    @event.listens_for(engine, 'connect')
    def fk_on(conn, _):
        conn.execute('PRAGMA foreign_keys=ON')
    Base.metadata.create_all(engine)
    def database():
        with Session(engine) as db:
            yield db
    app.dependency_overrides[get_db] = database
    def verify(token):
        if token not in ('a', 'b'):
            raise HTTPException(401, 'Not signed in')
        return {'sub': f'user_{token}'}
    monkeypatch.setattr(auth, 'verify_clerk_token', verify)
    monkeypatch.setattr(auth, 'fetch_clerk_profile', lambda uid: (uid+'@example.com', uid))
    try:
        with TestClient(app) as c:
            yield c
    finally:
        app.dependency_overrides.clear()
        engine.dispose()


def headers(who):
    return {'Authorization': f'Bearer {who}', 'X-GInfinity-Intent':'1'}


def add_transaction(client, who, description, amount, kind='expense', category='Shopping'):
    response = client.post('/api/transactions', headers=headers(who), json={
        'kind': kind, 'amount': amount, 'category': category,
        'description': description, 'transaction_date': '2026-10-12', 'account_id': None})
    assert response.status_code == 201, response.text


def ask(client, who, message):
    return client.post('/api/g/chat', headers=headers(who), json={'message': message, 'month':'2026-10'})


def test_instant_totals_no_model_needed(client, monkeypatch):
    add_transaction(client, 'a', 'GROCERIES', '47.25', category='Groceries')
    add_transaction(client, 'a', 'PAYCHECK', '500.00', kind='income', category='Salary')
    add_transaction(client, 'b', 'OTHER USER', '900.00')
    monkeypatch.setattr(g_ai, 'ask_local_model', lambda *args: pytest.fail('instant query must not invoke Ollama'))
    questions = [
        ('How much did I spend this month?', '$47.25'),
        ('What is my total income?', '$500.00'),
        ('What is my net cash flow?', '$452.75'),
        ('What are my biggest expense categories?', 'Groceries'),
    ]
    for question, expected in questions:
        response = ask(client, 'a', question)
        assert response.status_code == 200, response.text
        result = response.json()
        assert expected in result['answer']
        assert result['mode'] == 'instant'
        assert result['model'] == 'verified-calculation'
        assert isinstance(result['duration_ms'], int)
        assert result['verified']['expenses'] == '47.25'
        assert '900.00' not in result['answer']


def test_instant_works_when_ollama_offline(client, monkeypatch):
    monkeypatch.setattr(g_ai, 'ollama_endpoint', lambda: pytest.fail('instant answer should not hit Ollama'))
    response = ask(client, 'a', 'How much did I spend this month?')
    assert response.status_code == 200
    assert 'no transactions recorded' in response.json()['answer'].lower()
    assert response.json()['verified']['recorded_transactions'] == 0


def test_non_instant_questions_still_use_local_model(client, monkeypatch):
    record = []
    monkeypatch.setattr(g_ai, 'ask_local_model', lambda question, facts, history: (record.append(facts), 'Here is an explanation.')[1])
    response = ask(client, 'a', 'Why is my spending changing?')
    assert response.status_code == 200
    assert response.json()['mode'] == 'local_ai'
    assert record[0]['currency'] == 'USD'


def test_strip_model_internal_reasoning(client, monkeypatch):
    class FakeResponse:
        def raise_for_status(self): pass
        def json(self):
            return {'message': {'content': 'I am thinking through this...\n</think>\nYour recorded expenses are $47.25.'}}
    observed = {}
    class FakeClient:
        def __init__(self, **kwargs): pass
        def __enter__(self): return self
        def __exit__(self, *args): pass
        def post(self, url, json):
            observed['params'] = json
            return FakeResponse()
    monkeypatch.setattr(g_ai.httpx, 'Client', FakeClient)
    response = ask(client, 'a', 'Can you explain my spending patterns?')
    assert response.status_code == 200, response.text
    assert response.json()['answer'] == 'Your recorded expenses are $47.25.'
    assert observed['params']['think'] is False
    assert observed['params']['keep_alive'] == '30m'
    assert observed['params']['options']['num_predict'] <= 160


def test_unclosed_think_fail_closed():
    assert g_ai.final_answer_only('<think>Private chain of thought') == ''
    assert g_ai.final_answer_only('<think>reason</think> Final answer') == 'Final answer'
    assert g_ai.final_answer_only('reason</think> Final answer') == 'Final answer'
    assert g_ai.final_answer_only('Answer only') == 'Answer only'


def test_subscriptions_do_not_count_twice(client, monkeypatch):
    add_transaction(client, 'a', 'NETFLIX', '16.99', category='Subscriptions')
    monkeypatch.setattr(g_ai, 'ask_local_model', lambda *args: pytest.fail('instant query must not invoke model'))
    response = ask(client, 'a', 'How much am I spending on subscriptions?')
    assert response.status_code == 200, response.text
    assert response.json()['mode'] == 'instant'
    assert response.json()['verified']['expenses'] == '16.99'
