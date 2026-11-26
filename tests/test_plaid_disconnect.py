"""Disconnecting a Sandbox bank works even when Plaid has already forgotten the connection (no network)."""
from fastapi import HTTPException
from sqlalchemy.orm import Session

from backend import plaid_api
from backend.plaid_models import PlaidItem
from backend.user_models import User
from test_v04 import bearer, fixture_app  # noqa: F401  (pytest fixture reuse)


def connect(engine, clerk_id, plaid_id):
    with Session(engine) as db:
        owner = db.query(User).filter(User.clerk_user_id == clerk_id).one()
        item = PlaidItem(user_id=owner.id, plaid_item_id=plaid_id, access_token_encrypted='x', institution_name='First Platypus Bank')
        db.add(item); db.commit()
        return item.id


def remaining(engine):
    with Session(engine) as db:
        return sorted(i.plaid_item_id for i in db.query(PlaidItem).all())


def test_disconnect(fixture_app, monkeypatch):
    a, _, engine = fixture_app
    for token in ('test-token-a', 'test-token-b'):
        assert a.get('/api/accounts', headers=bearer(token)).status_code == 200  # provision users
    monkeypatch.setattr(plaid_api, 'access_token', lambda item: 'access-sandbox-token')
    calls = []
    outcome = {'error': None}

    def fake_request(path, fields):
        calls.append(path)
        if outcome['error']:
            raise HTTPException(502, f"Plaid Sandbox request failed ({outcome['error']})")
        return {}
    monkeypatch.setattr(plaid_api, 'plaid_request', fake_request)

    ok, gone, outage, other = (connect(engine, 'user_a', 'item-ok'), connect(engine, 'user_a', 'item-gone'),
                               connect(engine, 'user_a', 'item-outage'), connect(engine, 'user_b', 'item-bob'))
    # Normal case: Plaid revokes access, local copy removed.
    assert a.delete(f'/api/plaid/connections/{ok}', headers=bearer('test-token-a')).status_code == 200
    # Plaid no longer knows the Item: still removed locally instead of being stuck forever.
    outcome['error'] = 'ITEM_NOT_FOUND'
    assert a.delete(f'/api/plaid/connections/{gone}', headers=bearer('test-token-a')).status_code == 200
    # A real outage keeps the connection, so access can still be revoked later.
    outcome['error'] = 'INTERNAL_SERVER_ERROR'
    assert a.delete(f'/api/plaid/connections/{outage}', headers=bearer('test-token-a')).status_code == 502
    # Another user's connection is invisible.
    outcome['error'] = None
    assert a.delete(f'/api/plaid/connections/{other}', headers=bearer('test-token-a')).status_code == 404
    assert remaining(engine) == ['item-bob', 'item-outage']
    assert calls.count('/item/remove') == 3
