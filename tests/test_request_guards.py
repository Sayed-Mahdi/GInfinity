"""Rate limiting (SEC-01) and request-size cap (SEC-03)."""
from test_v04 import account, bearer, fixture_app  # noqa: F401  (pytest fixture reuse)


def test_per_user_limit_returns_429_with_retry_after(fixture_app, monkeypatch):
    a, b, _ = fixture_app
    monkeypatch.setenv('GINFINITY_RATE_LIMIT_USER_PER_MIN', '5')
    codes = [a.get('/api/accounts', headers=bearer('test-token-a')).status_code for _ in range(7)]
    assert codes[:5] == [200] * 5 and codes[5:] == [429, 429]
    limited = a.get('/api/accounts', headers=bearer('test-token-a'))
    assert int(limited.headers['Retry-After']) >= 1
    # Another user on the same client is unaffected.
    assert b.get('/api/accounts', headers=bearer('test-token-b')).status_code == 200


def test_rejected_tokens_never_spend_a_real_users_budget(fixture_app, monkeypatch):
    a, _, _ = fixture_app
    monkeypatch.setenv('GINFINITY_RATE_LIMIT_USER_PER_MIN', '3')
    for _ in range(10):  # invalid tokens fail verification before any per-user counting
        assert a.get('/api/accounts', headers=bearer('forged-token')).status_code == 401
    assert a.get('/api/accounts', headers=bearer('test-token-a')).status_code == 200


def test_per_ip_limit_applies_before_sign_in(fixture_app, monkeypatch):
    a, _, _ = fixture_app
    monkeypatch.setenv('GINFINITY_RATE_LIMIT_IP_PER_MIN', '4')
    codes = [a.get('/api/accounts').status_code for _ in range(6)]
    assert codes == [401] * 4 + [429, 429]


def test_heavy_endpoints_have_a_tighter_limit(fixture_app, monkeypatch):
    a, _, _ = fixture_app
    monkeypatch.setenv('GINFINITY_RATE_LIMIT_HEAVY_PER_MIN', '2')
    acct = a.post('/api/accounts', headers=bearer('test-token-a'), json=account('Imports')).json()['id']
    csv = b'Date,Description,Amount\n2026-11-01,COFFEE,-4.50\n'
    codes = [a.post('/api/imports/preview', headers=bearer('test-token-a'), data={'account_id': str(acct)},
                    files={'file': ('s.csv', csv, 'text/csv')}).status_code for _ in range(3)]
    assert codes == [200, 200, 429]
    assert a.get('/api/accounts', headers=bearer('test-token-a')).status_code == 200  # ordinary calls still fine


def test_oversized_request_is_refused_with_413(fixture_app, monkeypatch):
    a, _, _ = fixture_app
    monkeypatch.setenv('GINFINITY_MAX_REQUEST_BYTES', str(64 * 1024))
    big = b'x' * (65 * 1024)
    declared = a.post('/api/imports/preview', headers=bearer('test-token-a'), data={'account_id': '1'},
                      files={'file': ('s.csv', big, 'text/csv')})
    assert declared.status_code == 413

    def chunks():  # no Content-Length: counted while streaming
        for _ in range(3):
            yield b'y' * (32 * 1024)
    streamed = a.post('/api/transactions', headers={**bearer('test-token-a'), 'Content-Type': 'application/json'}, content=chunks())
    assert streamed.status_code == 413
    assert a.post('/api/accounts', headers=bearer('test-token-a'), json=account('Small')).status_code == 201
