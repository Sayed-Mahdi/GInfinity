"""v0.7.2: no visible model planning, instant small talk, verified financial answers unchanged."""
from fastapi import HTTPException
import pytest

from backend import g_ai
from test_v071 import client, ask, add_transaction  # noqa: F401


def test_greeting_skips_database_and_model(client, monkeypatch):
    monkeypatch.setattr(g_ai, 'financial_snapshot', lambda *a, **k: pytest.fail('greeting should not read records'))
    monkeypatch.setattr(g_ai, 'ask_local_model', lambda *a, **k: pytest.fail('greeting should not run Ollama'))
    for phrase in ('hey', 'Hi!', 'HELLO G', 'good morning'):
        response = ask(client, 'a', phrase)
        assert response.status_code == 200, response.text
        data = response.json()
        assert data['mode'] == 'quick'
        assert data['verified'] is None
        assert 'what would you like' in data['answer'].lower()
        assert data['duration_ms'] < 1000


def test_quick_help_and_thanks(client, monkeypatch):
    monkeypatch.setattr(g_ai, 'ask_local_model', lambda *a: pytest.fail('no Ollama for simple chat'))
    assert 'subscription' in ask(client, 'a', 'What can you do?').json()['answer']
    assert 'welcome' in ask(client, 'a', 'Thanks!').json()['answer'].lower()


def test_ollama_json_response_only(client, monkeypatch):
    add_transaction(client, 'a', 'BOOKS', '19.00', category='Books')
    observed = {}
    class FakeResponse:
        def raise_for_status(self): pass
        def json(self):
            return {'message': {'thinking': 'Internal reasoning should never be shown.',
                                'content': '{"answer":"You spent $19.00 on books."}'}}
    class FakeClient:
        def __init__(self, **kwargs): pass
        def __enter__(self): return self
        def __exit__(self, *args): pass
        def post(self, url, json):
            observed['body'] = json
            return FakeResponse()
    monkeypatch.setattr(g_ai.httpx, 'Client', FakeClient)
    result = ask(client, 'a', 'Can you analyze these expenses?')
    assert result.status_code == 200, result.text
    assert result.json()['answer'] == 'You spent $19.00 on books.'
    assert result.json()['mode'] == 'local_ai'
    assert result.json()['verified']['expenses'] == '19.00'
    assert observed['body']['think'] is False
    assert observed['body']['format']['required'] == ['answer']
    assert observed['body']['format']['additionalProperties'] is False


def test_no_untagged_reasoning_leaks():
    payload = {'message': {'content': "We are given the verified financial data for October 2026.\n"
        "The user says hey, so I should respond with a greeting.\nImportant:\n"
        "- The user has verified totals."}}
    with pytest.raises(HTTPException) as err:
        g_ai._clean_model_response(payload)
    assert err.value.status_code == 503
    assert 'verified financial' not in err.value.detail


def test_reject_reasoning_even_inside_json():
    with pytest.raises(HTTPException) as err:
        g_ai._clean_model_response({'message': {'content': '{"answer":"The user asks how much they spent. I should check."}'}})
    assert err.value.status_code == 503


def test_legacy_final_after_think_and_plain_simple_final():
    assert g_ai._clean_model_response({'message': {'content': 'Let me think... </think> Your expenses are $100.'}}) == 'Your expenses are $100.'
    assert g_ai._clean_model_response({'message': {'content': 'Recorded expenses total $60.00.'}}) == 'Recorded expenses total $60.00.'


def test_invalid_period_even_for_greeting(client):
    result = client.post('/api/g/chat', headers={'Authorization': 'Bearer a', 'X-GInfinity-Intent': '1'},
                         json={'message':'hey', 'month': '2026-14'})
    assert result.status_code == 422


def test_financial_instant_mode_preserved(client, monkeypatch):
    add_transaction(client, 'a', 'Groceries', '32.75', category='Groceries')
    monkeypatch.setattr(g_ai, 'ask_local_model', lambda *a: pytest.fail('instant totals must bypass model'))
    result = ask(client, 'a', 'How much did I spend this month?')
    assert result.status_code == 200, result.text
    assert result.json()['mode'] == 'instant'
    assert '$32.75' in result.json()['answer']
