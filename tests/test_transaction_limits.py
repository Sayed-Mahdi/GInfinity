"""Transaction and transfer lists can return more than 100 rows, newest by date first (no network)."""
from datetime import date, timedelta

from sqlalchemy.orm import Session

from backend.models import Transaction
from backend.user_models import User
from test_v04 import account, bearer, fixture_app  # noqa: F401  (pytest fixture reuse)


def test_lists_return_more_than_100_rows(fixture_app):
    a, _, engine = fixture_app
    first = a.post('/api/accounts', headers=bearer('test-token-a'), json=account('One')).json()
    second = a.post('/api/accounts', headers=bearer('test-token-a'), json=account('Two')).json()
    with Session(engine) as db:
        owner = db.query(User).filter(User.clerk_user_id == 'user_a').one()
        start = date(2026, 1, 1)
        db.add_all(Transaction(user_id=owner.id, kind='expense', amount=1, category='Coffee',
                               transaction_date=start + timedelta(days=i)) for i in range(120))
        db.commit()
    for i in range(105):
        assert a.post('/api/transfers', headers=bearer('test-token-a'), json={
            'source_account_id': first['id'], 'destination_account_id': second['id'],
            'amount': '1.00', 'transfer_date': '2026-02-01'}).status_code == 201

    default = a.get('/api/transactions', headers=bearer('test-token-a')).json()
    everything = a.get('/api/transactions?limit=1000', headers=bearer('test-token-a')).json()
    assert len(default) == 100 and len(everything) == 120
    dates = [row['transaction_date'] for row in everything]
    assert dates == sorted(dates, reverse=True)  # newest first, so a cap drops the oldest rows
    assert len(a.get('/api/transfers', headers=bearer('test-token-a')).json()) == 100
    assert len(a.get('/api/transfers?limit=1000', headers=bearer('test-token-a')).json()) == 105
    assert a.get('/api/transactions?limit=1001', headers=bearer('test-token-a')).status_code == 422
    assert a.get('/api/transactions?limit=0', headers=bearer('test-token-a')).status_code == 422
