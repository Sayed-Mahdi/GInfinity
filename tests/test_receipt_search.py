"""Receipt and Vault search match product names, not the JSON field names they are stored under."""
from datetime import date
from decimal import Decimal

from sqlalchemy.orm import Session

from backend.receipt_models import SmartReceipt
from backend.user_models import User
from test_v04 import bearer, fixture_app  # noqa: F401  (pytest fixture reuse)


def seed(engine):
    with Session(engine) as db:
        owner = db.query(User).filter(User.clerk_user_id == 'user_a').one()
        for i, (merchant, items) in enumerate([
            ('Trader Joes', [{'name': 'Oat milk', 'price': '3.49', 'quantity': '1'}]),
            ('Hardware Hub', [{'name': 'Price tag gun', 'price': '12.00', 'quantity': '1'}]),
            ('Corner Cafe', None),
        ]):
            db.add(SmartReceipt(user_id=owner.id, sha256=f'{i:064x}', merchant=merchant, purchase_date=date(2026, 10, 1 + i),
                                total=Decimal('10.00'), category='Groceries', items=items))
        db.commit()


def merchants(response):
    assert response.status_code == 200, response.text
    body = response.json()
    rows = body['entries'] if isinstance(body, dict) else body
    return sorted(r.get('merchant') or r.get('title') for r in rows)


def test_search_ignores_json_field_names(fixture_app):
    a, _, engine = fixture_app
    assert a.get('/api/accounts', headers=bearer('test-token-a')).status_code == 200  # provisions user_a
    seed(engine)
    for path in ('/api/receipts/search?q=', '/api/vault?q='):
        assert merchants(a.get(path + 'price', headers=bearer('test-token-a'))) == ['Hardware Hub']  # product name only
        assert merchants(a.get(path + 'quantity', headers=bearer('test-token-a'))) == []
        assert merchants(a.get(path + 'oat milk', headers=bearer('test-token-a'))) == ['Trader Joes']
        assert merchants(a.get(path + 'cafe', headers=bearer('test-token-a'))) == ['Corner Cafe']
    # Other users never see these receipts.
    assert merchants(a.get('/api/receipts/search?q=oat', headers=bearer('test-token-b'))) == []
