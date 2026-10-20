"""Offline v0.5 CSV import checks: isolation, review, idempotency, robustness."""
from io import BytesIO
from sqlalchemy import create_engine, event, select, func
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool
from fastapi.testclient import TestClient
from fastapi import HTTPException
import pytest

from backend import auth
from backend.auth import get_db
from backend.models import Base, Transaction
from backend.account_models import Account  # noqa: F401
from backend.import_models import ImportReceipt  # noqa: F401
from backend.postgres_app import app
from backend.imports_api import parse_csv_bytes


@pytest.fixture
def clients(monkeypatch):
    engine = create_engine('sqlite+pysqlite://', connect_args={'check_same_thread': False}, poolclass=StaticPool)
    @event.listens_for(engine, 'connect')
    def keys(connection, _):
        connection.execute('PRAGMA foreign_keys=ON')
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
            yield a,b,engine
    finally:
        app.dependency_overrides.clear()
        engine.dispose()


def headers(token):
    return {'Authorization': 'Bearer ' + token}


def make_account(client, token):
    response=client.post('/api/accounts', headers=headers(token), json={
        'name':'Checking', 'account_type':'checking', 'currency':'USD', 'opening_balance':'1000.00'})
    assert response.status_code==201, response.text
    return response.json()['id']


def preview(client, token, account_id, csv_data, sign='positive_income'):
    return client.post('/api/imports/preview', headers=headers(token),
                       data={'account_id':str(account_id), 'sign':sign},
                       files={'file':('statement.csv', BytesIO(csv_data), 'text/csv')})


def commit(client, token, account_id, csv_data, sha256, indices, categories='{}', sign='positive_income'):
    import json
    return client.post('/api/imports/commit', headers=headers(token),
                       data={'account_id':str(account_id), 'sign':sign, 'sha256':sha256,
                             'selected':json.dumps(indices), 'categories':categories},
                       files={'file':('statement.csv', BytesIO(csv_data), 'text/csv')})


CSV = b'Date,Description,Amount\n2026-10-19,Whole Foods,-24.99\n2026-10-20,PAYROLL,1200.00\n'


def test_csv_preview_then_commit_and_second_import_is_duplicate(clients):
    a,_,engine=clients
    aid=make_account(a,'a')
    result=preview(a,'a',aid,CSV)
    assert result.status_code==200, result.text
    js=result.json()
    assert js['eligible']==2
    assert [r['kind'] for r in js['rows']]==['expense','income']
    assert js['rows'][0]['category']=='Groceries'
    confirmed=commit(a,'a',aid,CSV,js['sha256'],[0,1],'{"0":"Food & Essentials"}')
    assert confirmed.status_code==200, confirmed.text
    assert confirmed.json()['imported']==2
    assert a.get('/api/summary',headers=headers('a')).json()['net_cash_flow']=='1175.01'
    rows=a.get('/api/transactions',headers=headers('a')).json()
    assert {r['category'] for r in rows} == {'Food & Essentials','Income'}
    again=preview(a,'a',aid,CSV).json()
    assert again['duplicates']==2 and again['eligible']==0
    still=commit(a,'a',aid,CSV,js['sha256'],[0,1])
    assert still.status_code==200 and still.json()['imported']==0 and still.json()['duplicate_skipped']==2
    with Session(engine) as db:
        assert db.scalar(select(func.count()).select_from(ImportReceipt))==2


def test_cross_user_account_rejected_and_financial_data_stays_private(clients):
    a,b,_=clients
    aid=make_account(a,'a')
    assert preview(b,'b',aid,CSV).status_code==422
    js=preview(a,'a',aid,CSV).json()
    assert commit(b,'b',aid,CSV,js['sha256'],[0]).status_code==422
    assert commit(a,'a',aid,CSV,js['sha256'],[0]).status_code==200
    assert b.get('/api/transactions',headers=headers('b')).json()==[]
    assert b.get('/api/summary',headers=headers('b')).json()['total_expenses']=='0.00'
    assert a.get('/api/transactions',headers=headers('a')).json()[0]['description']=='Whole Foods'


def test_file_change_and_invalid_selection_refused_without_writes(clients):
    a,_,engine=clients
    aid=make_account(a,'a')
    js=preview(a,'a',aid,CSV).json()
    changed=CSV.replace(b'24.99', b'25.99')
    assert commit(a,'a',aid,changed,js['sha256'],[0]).status_code==409
    assert commit(a,'a',aid,CSV,js['sha256'],[999]).status_code==422
    assert commit(a,'a',aid,CSV,js['sha256'],[0,0]).status_code==422
    assert commit(a,'a',aid,CSV,js['sha256'],[0],'{"0":""}').status_code==422
    with Session(engine) as db:
        assert db.scalar(select(func.count()).select_from(Transaction))==0


def test_debit_credit_and_sign_conventions(clients):
    a,_,_=clients
    aid=make_account(a,'a')
    content=b'Transaction Date,Memo,Debit,Credit\n10/19/2026,Coffee,$5.00,\n10/20/2026,Salary,,$400.00\n'
    js=preview(a,'a',aid,content).json()
    assert [(r['kind'],r['amount']) for r in js['rows']]==[('expense','5.00'),('income','400.00')]
    positive=b'Date,Description,Amount\n2026-10-19,Shop,10.00\n'
    js2=preview(a,'a',aid,positive,sign='positive_expense').json()
    assert js2['rows'][0]['kind']=='expense'


def test_transfer_candidates_skipped_and_duplicate_identical_rows_allowed(clients):
    a,_,_=clients
    aid=make_account(a,'a')
    raw=b'Date,Description,Amount\n2026-10-20,CREDIT CARD PAYMENT,-75.00\n2026-10-20,Coffee,-4.00\n2026-10-20,Coffee,-4.00\n'
    js=preview(a,'a',aid,raw).json()
    assert js['review']==1 and js['eligible']==2
    assert js['rows'][1]['fingerprint']!=js['rows'][2]['fingerprint']
    assert commit(a,'a',aid,raw,js['sha256'],[0]).status_code==422
    assert commit(a,'a',aid,raw,js['sha256'],[1,2]).json()['imported']==2


def test_rejects_bad_csv_and_unauthenticated(clients):
    a,_,_=clients
    aid=make_account(a,'a')
    assert a.post('/api/imports/preview', data={'account_id':str(aid)},
                  files={'file':('statement.csv',CSV,'text/csv')}).status_code==401
    assert preview(a,'a',aid,b'Unknown,Bad\n1,2\n').status_code==422
    assert preview(a,'a',aid,b'\x00\xff').status_code==422
    assert preview(a,'a',aid,b'Date,Description,Amount\n2026-10-20,Invalid,0.00\n').json()['invalid']==1
    assert preview(a,'a',aid,b'Date,Description,Amount,Currency\n2026-10-20,Test,12.00,EUR\n').json()['invalid']==1
    assert preview(a,'a',aid,b'Date,Description,Amount\n' + b'2026-10-20,Test,-2\n'*1001).status_code==413
    assert preview(a,'a',aid,b'Date,Description,Amount\n'+b'A'*(2*1024*1024)).status_code==413


def test_delete_imported_transaction_clears_receipt(clients):
    a,_,_=clients
    aid=make_account(a,'a')
    js=preview(a,'a',aid,CSV).json()
    assert commit(a,'a',aid,CSV,js['sha256'],[0]).json()['imported']==1
    tx=a.get('/api/transactions',headers=headers('a')).json()[0]
    assert a.delete(f'/api/transactions/{tx["id"]}',headers=headers('a')).status_code==200
    assert preview(a,'a',aid,CSV).json()['eligible']==2
