"""v0.6 recurring expense detection and authenticated review isolation."""
from datetime import date, timedelta
from decimal import Decimal

from fastapi import HTTPException
from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine, event, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from backend import auth
from backend.auth import get_db
from backend.account_models import Account  # noqa F401
from backend.import_models import ImportReceipt  # noqa F401
from backend.subscription_models import SubscriptionDecision  # noqa F401
from backend.models import Base, Transaction
from backend.postgres_app import app
from backend.subscription_engine import cadence_for, detect_subscriptions


@pytest.fixture
def clients(monkeypatch):
    engine = create_engine('sqlite+pysqlite://', connect_args={'check_same_thread': False}, poolclass=StaticPool)
    @event.listens_for(engine, 'connect')
    def foreign_keys(con, _):
        con.execute('PRAGMA foreign_keys=ON')
    Base.metadata.create_all(engine)
    def get_test_db():
        with Session(engine) as db:
            yield db
    app.dependency_overrides[get_db] = get_test_db
    def verify(token):
        if token not in ('a', 'b'):
            raise HTTPException(401, 'Not signed in')
        return {'sub': 'user_' + token}
    monkeypatch.setattr(auth, 'verify_clerk_token', verify)
    monkeypatch.setattr(auth, 'fetch_clerk_profile', lambda uid: (uid+'@example.com', uid))
    try:
        with TestClient(app, headers={'X-GInfinity-Intent':'1'}) as a, TestClient(app, headers={'X-GInfinity-Intent':'1'}) as b:
            yield a, b, engine
    finally:
        app.dependency_overrides.clear()
        engine.dispose()


def head(who):
    return {'Authorization': f'Bearer {who}'}


def add_tx(client, user, desc, amount, ago, category='Other', account_id=None, kind='expense'):
    response = client.post('/api/transactions', json={
        'description': desc, 'kind': kind, 'amount': str(amount), 'category': category,
        'transaction_date': (date.today() - timedelta(days=ago)).isoformat(),
        'account_id': account_id,
    }, headers=head(user))
    assert response.status_code == 201, response.text


def add_monthly(client, user, desc='NETFLIX.COM', amounts=('14.99', '14.99', '15.99'), account=None):
    for ago, amount in zip((72, 42, 12), amounts):
        add_tx(client, user, desc, amount, ago, category='Subscriptions', account_id=account)


def report(client, who):
    res = client.get('/api/subscriptions', headers=head(who))
    assert res.status_code == 200, res.text
    return res.json()


def test_known_subscription_detects_monthly_cycle_and_price_increase(clients):
    a, _, _ = clients
    add_monthly(a, 'a')
    result = report(a, 'a')
    assert result['summary']['likely_active'] == 1
    assert result['summary']['price_increases'] == 1
    item = result['items'][0]
    assert item['merchant'] == 'Netflix'
    assert item['frequency'] == 'monthly'
    assert item['price_change'] == '1.00'
    assert item['monthly_equivalent'] == '15.99'
    assert item['status'] == 'likely'
    assert item['next_due_estimate'] is not None


def test_no_guessing_from_one_payment(clients):
    a, _, _ = clients
    add_tx(a, 'a', 'SPOTIFY USA', '11.99', 8, 'Subscriptions')
    r = report(a, 'a')
    assert r['summary']['likely_active'] == 0
    assert r['summary']['monthly_estimate'] == '0.00'
    assert len(r['items']) == 1
    assert r['items'][0]['status'] == 'review'
    assert r['items'][0]['frequency'] is None


def test_unknown_merchant_requires_confirmation_and_fixed_recurrence(clients):
    a, _, _ = clients
    for offset in (72, 42, 12):
        add_tx(a, 'a', 'ACME FITNESS SUBSCRIPTION 1234', '49.00', offset)
    result = report(a, 'a')
    assert result['summary']['likely_active'] == 0
    assert result['summary']['needs_review'] == 1
    item = result['items'][0]
    assert item['status'] == 'review'
    assert item['frequency'] == 'monthly'
    decision = a.put('/api/subscriptions/'+item['key'], json={'action':'confirm'}, headers=head('a'))
    assert decision.status_code == 200, decision.text
    confirmed = report(a, 'a')
    assert confirmed['items'][0]['status'] == 'confirmed'
    assert confirmed['summary']['monthly_estimate'] == '49.00'


def test_review_ignore_reset_is_user_scoped(clients):
    a,b,engine = clients
    add_monthly(a, 'a', 'NETFLIX.COM')
    add_monthly(b, 'b', 'NETFLIX.COM')
    own = report(a, 'a')['items'][0]
    other = report(b, 'b')['items'][0]
    assert own['key'] == other['key']  # same merchant/unassigned; owner is enforced server-side
    assert a.put('/api/subscriptions/'+own['key'], json={'action':'ignore'}, headers=head('a')).status_code == 200
    assert report(a, 'a')['items'][0]['status'] == 'ignored'
    assert report(a, 'a')['summary']['likely_active'] == 0
    assert report(b, 'b')['items'][0]['status'] == 'likely'
    assert report(b, 'b')['summary']['likely_active'] == 1
    assert a.put('/api/subscriptions/'+own['key'], json={'action':'reset'}, headers=head('a')).status_code == 200
    assert report(a, 'a')['items'][0]['status'] == 'likely'
    with Session(engine) as db:
        assert db.scalars(select(SubscriptionDecision)).all() == []


def test_foreign_candidate_cannot_be_modified(clients):
    a,b,_=clients
    add_monthly(a,'a')
    key = report(a, 'a')['items'][0]['key']
    assert b.put('/api/subscriptions/'+key, json={'action':'ignore'}, headers=head('b')).status_code == 404
    assert b.get('/api/subscriptions').status_code == 401
    assert a.put('/api/subscriptions/'+key, json={'action':'incorrect'}, headers=head('a')).status_code == 422
    assert a.put('/api/subscriptions/'+'0'*40, json={'action':'confirm'}, headers=head('a')).status_code == 404


def test_no_false_subscriptions_from_bills_transfers_and_sporadic_shopping(clients):
    a,_,_=clients
    for offset in (72, 42, 12):
        for desc,category in [('RENT PAYMENT','Rent'),('ONLINE TRANSFER TO SAVINGS','Other'),
                              ('CREDIT CARD PAYMENT','Other'),('ELECTRIC BILL','Utilities'),
                              ('WHOLE FOODS','Groceries')]:
            add_tx(a,'a',desc,'100.00',offset,category)
    add_tx(a,'a','SOME UNKNOWN SHOP','19.99',12)
    assert report(a,'a')['items'] == []


def test_same_provider_accounts_not_incorrectly_merged(clients):
    a, _, _=clients
    account_ids = []
    for name in ('Checking', 'Cash'):
        r = a.post('/api/accounts', headers=head('a'), json={
            'name':name,'account_type':'checking' if name == 'Checking' else 'cash',
            'opening_balance':'0.00','currency':'USD'})
        assert r.status_code == 201, r.text
        account_ids.append(r.json()['id'])
    for i in account_ids:
        add_monthly(a, 'a', account=i)
    result = report(a, 'a')
    assert len(result['items']) == 2
    assert result['summary']['likely_active'] == 2
    assert result['items'][0]['key'] != result['items'][1]['key']


def test_intervals_weekly_quarterly_yearly_and_irregular():
    today = date.today()
    assert cadence_for([today - timedelta(days=x) for x in (7,14,21)])[0] == 'weekly'
    assert cadence_for([today - timedelta(days=x) for x in (91,182)])[0] == 'quarterly'
    assert cadence_for([today - timedelta(days=x) for x in (365,730)])[0] == 'yearly'
    assert cadence_for([today - timedelta(days=x) for x in (1,3,100)])[0] is None


def test_old_subscriptions_flagged_possibly_ended_and_not_counted(clients):
    a,_,_=clients
    for offset in (255,225,195):
        add_tx(a,'a','SPOTIFY PREMIUM','11.99',offset,'Subscriptions')
    result = report(a,'a')
    assert result['items'][0]['status'] == 'possibly_ended'
    assert result['summary']['likely_active'] == 0
    assert result['summary']['possibly_ended'] == 1


def test_statement_import_detected_without_manual_subscription_entry(clients):
    """v0.5 CSV statements flow into v0.6 without a second import process."""
    import io
    import json
    a, _, _ = clients
    account = a.post('/api/accounts', headers=head('a'), json={
        'name':'Subscription Test','account_type':'checking','opening_balance':'0.00','currency':'USD'})
    assert account.status_code == 201, account.text
    aid = account.json()['id']
    lines = ['Date,Description,Amount']
    for days in (72, 42, 12):
        lines.append(f'{(date.today() - timedelta(days=days)).isoformat()},SPOTIFY USA,-11.99')
    payload = ('\n'.join(lines) + '\n').encode()
    r = a.post('/api/imports/preview', headers=head('a'),
               data={'account_id':str(aid),'sign':'positive_income'},
               files={'file':('sample.csv', io.BytesIO(payload), 'text/csv')})
    assert r.status_code == 200, r.text
    contents = r.json()
    commit = a.post('/api/imports/commit', headers=head('a'),
                    data={'account_id':str(aid),'sign':'positive_income','sha256':contents['sha256'],
                          'selected':json.dumps([0,1,2]), 'categories':'{}'},
                    files={'file':('sample.csv', io.BytesIO(payload), 'text/csv')})
    assert commit.status_code == 200, commit.text
    assert commit.json()['imported'] == 3
    scanned = report(a, 'a')
    assert scanned['summary']['likely_active'] == 1
    assert scanned['items'][0]['merchant'] == 'Spotify'
    again = a.post('/api/imports/preview', headers=head('a'),
                   data={'account_id':str(aid)},
                   files={'file':('sample.csv',io.BytesIO(payload),'text/csv')})
    assert again.status_code == 200
    assert again.json()['duplicates'] == 3


def test_unknown_category_subscription_needs_review_even_with_two_charges(clients):
    a,_,_=clients
    for offset in (42,12):
        add_tx(a,'a','UNKNOWN MEDIA CLUB MONTHLY','8.00',offset,'Subscriptions')
    r = report(a,'a')
    assert r['summary']['likely_active'] == 0
    assert r['summary']['needs_review'] == 1
    assert r['items'][0]['is_known_provider'] is False
