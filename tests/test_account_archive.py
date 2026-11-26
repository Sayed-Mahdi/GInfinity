"""Archived manual accounts keep their history but accept no new ledger activity (no network)."""
from datetime import datetime, timezone

import pytest
from fastapi import HTTPException
from sqlalchemy.orm import Session

from backend.account_models import Account
from backend.imports_api import checked_account
from test_v04 import account, bearer, fixture_app, transaction  # noqa: F401  (pytest fixture reuse)


def archive(engine, account_id):
    # The lifecycle route uses PostgreSQL row locks, so set the flag directly in SQLite.
    with Session(engine) as db:
        db.get(Account, account_id).archived_at = datetime.now(timezone.utc)
        db.commit()


def test_archived_account_is_read_only_but_keeps_history(fixture_app):
    a, _, engine = fixture_app
    old = a.post('/api/accounts', headers=bearer('test-token-a'), json=account('Old checking')).json()
    live = a.post('/api/accounts', headers=bearer('test-token-a'), json=account('Live checking')).json()
    tx = a.post('/api/transactions', headers=bearer('test-token-a'), json=transaction(old['id'])).json()
    archive(engine, old['id'])

    listed = {x['id']: x for x in a.get('/api/accounts', headers=bearer('test-token-a')).json()}
    assert listed[old['id']]['archived'] is True and listed[live['id']]['archived'] is False
    assert listed[old['id']]['balance'] == '88.00'  # history and balance are preserved

    # No new transactions, no moving transactions in or out, no edits or deletes of its history.
    assert a.post('/api/transactions', headers=bearer('test-token-a'), json=transaction(old['id'])).status_code == 409
    assert a.put(f"/api/transactions/{tx['id']}", headers=bearer('test-token-a'), json=transaction(live['id'])).status_code == 409
    assert a.delete(f"/api/transactions/{tx['id']}", headers=bearer('test-token-a')).status_code == 409
    moved = a.post('/api/transactions', headers=bearer('test-token-a'), json=transaction(live['id'])).json()
    assert a.put(f"/api/transactions/{moved['id']}", headers=bearer('test-token-a'), json=transaction(old['id'])).status_code == 409

    # Transfers in either direction are refused.
    for source, destination in ((old['id'], live['id']), (live['id'], old['id'])):
        response = a.post('/api/transfers', headers=bearer('test-token-a'), json={
            'source_account_id': source, 'destination_account_id': destination,
            'amount': '5.00', 'transfer_date': '2026-10-21'})
        assert response.status_code == 409, response.text

    # Statement imports are refused too.
    with Session(engine) as db:
        user_id = db.get(Account, old['id']).user_id
        with pytest.raises(HTTPException) as refused:
            checked_account(db, user_id, old['id'])
        assert refused.value.status_code == 409
        assert checked_account(db, user_id, live['id']).id == live['id']

    # Unassigned transactions and active accounts are unaffected.
    assert a.post('/api/transactions', headers=bearer('test-token-a'), json=transaction(None)).status_code == 201
    assert a.put(f"/api/transactions/{moved['id']}", headers=bearer('test-token-a'), json=transaction(live['id'], '15.00')).status_code == 200
