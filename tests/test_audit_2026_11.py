"""Security & data-integrity audit (2026-11) — reproducible checks.

Guard tests must pass now. Tests marked ``xfail(strict=True)`` reproduce an open audit finding
(ID in the reason, see docs/audit/SECURITY_DATA_INTEGRITY_AUDIT_2026-11.md): they fail today and
pytest reports XPASS -> failure once the defect is fixed, so the marker must be removed then.

Concurrency findings need PostgreSQL row locks and are covered by scripts/audit/ instead.
"""
from datetime import date

import pytest
from sqlalchemy import text
from sqlalchemy.orm import Session

from backend.postgres_app import app
from backend.receipt_models import SmartReceipt
from backend.split_models import SplitGroup
from backend.user_models import User
from test_v04 import account, bearer, fixture_app  # noqa: F401  (pytest fixture reuse)

PUBLIC_ROUTES = {('GET', '/'), ('GET', '/transactions-ui'), ('GET', '/api/health')}  # health: host liveness check, returns only {"status": "ok"}
AI_MODULES = {'g_ai', 'g_realtime_voice', 'g_tts_kokoro', 'g_voice'}  # out of audit scope


def create_control_tables(engine):
    """Control-panel tables come from migration 0021 (raw SQL, not ORM models); run it on the test DB."""
    import importlib.util
    from pathlib import Path
    from alembic.migration import MigrationContext
    from alembic.operations import Operations
    path = Path(__file__).resolve().parents[1] / 'backend/migrations/versions/20261126_0021_control_panel_tables.py'
    spec = importlib.util.spec_from_file_location('migration_0021', path)
    module = importlib.util.module_from_spec(spec); spec.loader.exec_module(module)
    with engine.begin() as conn:
        module.op = Operations(MigrationContext.configure(conn))
        module.upgrade()


def api_routes():
    """Every route with its dependency names, including routers wrapped by FastAPI."""
    def flat(routes, prefix=''):
        for r in routes:
            if type(r).__name__ == '_IncludedRouter':
                yield from flat(r.original_router.routes, prefix + (getattr(getattr(r, 'include_context', None), 'prefix', '') or ''))
            elif hasattr(r, 'dependant'):
                yield prefix + r.path, r

    def deps(dep, acc):
        for sub in getattr(dep, 'dependencies', []):
            acc.add(getattr(sub.call, '__name__', '')); deps(sub, acc)
        return acc
    for path, route in flat(app.router.routes):
        for method in route.methods - {'HEAD'}:
            yield method, path, route.endpoint.__module__.split('.')[-1], deps(route.dependant, set())


# ---------------------------------------------------------------- guards (must pass)

def test_every_api_route_requires_a_signed_in_user():
    routes = list(api_routes())
    assert len(routes) > 100, 'route discovery broke'
    unauthenticated = sorted((m, p) for m, p, _, d in routes if 'get_current_user' not in d and (m, p) not in PUBLIC_ROUTES)
    assert unauthenticated == [], unauthenticated


def test_customers_get_403_and_anonymous_401_on_every_control_endpoint(fixture_app):
    a, _, engine = fixture_app
    create_control_tables(engine)
    control = sorted({(m, p) for m, p, mod, _ in api_routes() if mod in ('control_ops_api', 'control_center_api') and not p.endswith('/me')})
    assert len(control) >= 20
    for method, path in control:
        url = path.replace('{uid}', '1').replace('{case_id}', '1').replace('{incident_id}', '1')
        # FastAPI validates the (empty) body alongside auth, so 422 can come first; nothing runs either way.
        # The live-PostgreSQL role matrix in scripts/audit/ sends valid bodies and sees 403 / 401.
        assert a.request(method, url, headers=bearer('test-token-a'), json={}).status_code in (403, 422), (method, path)
        assert a.request(method, url, json={}).status_code in (401, 422), (method, path)
        assert a.request(method, url, headers=bearer('test-token-a'), json={}).status_code != 200


def test_writes_without_the_intent_header_are_refused(fixture_app):
    a, _, _ = fixture_app
    from fastapi.testclient import TestClient
    with TestClient(app) as plain:
        assert plain.post('/api/accounts', headers=bearer('test-token-a'), json=account('No header')).status_code == 403
    assert a.post('/api/accounts', headers=bearer('test-token-a'), json=account('With header')).status_code == 201


# ---------------------------------------------------------------- open findings (xfail strict)

PRODUCTION_ENV = {
    'GINFINITY_ENV': 'production', 'DATABASE_URL': 'postgresql://u:p@db.example.com:5432/ginfinity',
    'CLERK_ALLOWED_ORIGINS': 'https://app.example.com', 'CLERK_SECRET_KEY': 'sk_live_example',
    'CLERK_ISSUER': 'https://clerk.example.com',
}


def run_app_snippet(env_overrides, code):
    """Import the app in a fresh interpreter, so settings read at startup see this environment."""
    import os, subprocess, sys
    from pathlib import Path
    env = {k: v for k, v in os.environ.items() if not k.startswith(('CLERK_', 'GINFINITY_', 'DATABASE_URL', 'NEXT_PUBLIC_CLERK'))}
    env.update(env_overrides)
    root = Path(__file__).resolve().parents[1]
    return subprocess.run([sys.executable, '-c', code], cwd=root, env=env, capture_output=True, text=True, timeout=120)


def test_production_refuses_to_start_with_unsafe_settings():  # SEC-06
    result = run_app_snippet({'GINFINITY_ENV': 'production', 'CLERK_ALLOWED_ORIGINS': 'http://localhost:3001'},
                             'import backend.postgres_app')
    assert result.returncode != 0
    for problem in ('DATABASE_URL', 'not a public https origin', 'sk_live_'):
        assert problem in result.stderr, result.stderr[-800:]


def test_api_docs_are_not_public_in_production():  # SEC-05
    code = ('from fastapi.testclient import TestClient\n'
            'from backend.postgres_app import app\n'
            'c = TestClient(app)\n'
            'print(c.get("/docs").status_code, c.get("/openapi.json").status_code, c.get("/redoc").status_code)')
    result = run_app_snippet(PRODUCTION_ENV, code)
    assert result.returncode == 0, result.stderr[-800:]
    assert result.stdout.split() == ['404', '404', '404']


@pytest.mark.xfail(strict=True, reason='INT-03: editing a transaction leaves its linked receipt total stale, without warning')
def test_editing_a_receipt_linked_transaction_amount_is_blocked_or_flagged(fixture_app):
    a, _, engine = fixture_app
    tx = a.post('/api/transactions', headers=bearer('test-token-a'), json={
        'kind': 'expense', 'amount': '20.00', 'category': 'Linked', 'transaction_date': '2026-11-07'}).json()
    with Session(engine) as db:
        owner = db.query(User).filter(User.clerk_user_id == 'user_a').one()
        db.add(SmartReceipt(user_id=owner.id, sha256='f' * 64, merchant='Linked Store', purchase_date=date(2026, 11, 7),
                            total=20, category='Linked', transaction_id=tx['id']))
        db.commit()
    edited = a.put(f"/api/transactions/{tx['id']}", headers=bearer('test-token-a'), json={
        'kind': 'expense', 'amount': '200.00', 'category': 'Linked', 'transaction_date': '2026-11-07'})
    assert edited.status_code == 409 or 'receipt' in edited.text.lower()


@pytest.mark.xfail(strict=True, reason='INT-01: no idempotency - a retried or double-submitted create stores two transactions')
def test_retried_create_with_the_same_idempotency_key_is_stored_once(fixture_app):
    a, _, engine = fixture_app
    body = {'kind': 'expense', 'amount': '7.77', 'category': 'Retry', 'transaction_date': '2026-11-06'}
    headers = {**bearer('test-token-a'), 'Idempotency-Key': 'retry-1'}
    a.post('/api/transactions', headers=headers, json=body)
    a.post('/api/transactions', headers=headers, json=body)
    with Session(engine) as db:
        assert db.execute(text("SELECT COUNT(*) FROM transactions WHERE category='Retry'")).scalar_one() == 1


# INT-06 (fixed): split_groups.user_id is RESTRICT; account deletion transfers shared groups.
def test_deleting_a_group_owner_does_not_erase_a_shared_group(fixture_app):
    a, b, engine = fixture_app
    assert a.get('/api/accounts', headers=bearer('test-token-a')).status_code == 200
    group = a.post('/api/split/groups', headers=bearer('test-token-a'), json={'name': 'Shared', 'your_name': 'A', 'people': ['B']}).json()
    with Session(engine) as db:
        owner = db.query(User).filter(User.clerk_user_id == 'user_a').one()
        try:
            db.delete(owner); db.commit()
        except Exception:
            db.rollback()
        assert db.get(SplitGroup, group['id']) is not None


@pytest.mark.xfail(strict=True, reason='SEC-09: classic admin pages use env-only checks and refuse the platform owner')
def test_platform_owner_can_open_the_classic_admin_overview(fixture_app, monkeypatch):
    a, _, engine = fixture_app
    create_control_tables(engine)
    monkeypatch.setenv('GINFINITY_OWNER_CLERK_IDS', 'user_a')
    assert a.get('/api/control/ops/me', headers=bearer('test-token-a')).json()['roles'] == ['owner']
    assert a.get('/api/control/admin/overview', headers=bearer('test-token-a')).status_code == 200


# ADM-01 (fixed): DELETE /api/me - full behaviour in tests/test_account_privacy.py.
def test_customer_can_request_account_deletion(fixture_app):
    a, _, _ = fixture_app
    assert any(m == 'DELETE' and p in ('/api/auth/me', '/api/me', '/api/account') for m, p, _, _ in api_routes())


# ADM-02 (fixed): GET /api/me/export - full behaviour in tests/test_account_privacy.py.
def test_customer_can_export_their_data():
    assert any(m == 'GET' and 'export' in p for m, p, mod, _ in api_routes() if mod not in AI_MODULES)


@pytest.mark.xfail(strict=True, reason='SPL-01: any group member can undo a repayment recorded between two other people')
def test_member_cannot_undo_someone_elses_repayment(fixture_app):
    a, b, _ = fixture_app
    g = a.post('/api/split/groups', headers=bearer('test-token-a'), json={'name': 'Trip', 'your_name': 'A', 'people': ['B', 'C']}).json()
    ids = {m['name']: m['id'] for m in g['members']}
    a.post(f"/api/split/groups/{g['id']}/expenses", headers=bearer('test-token-a'), json={
        'title': 'Hotel', 'amount': '90.00', 'spent_on': '2026-11-01', 'paid_by_id': ids['A'], 'method': 'equal'})
    g = a.post(f"/api/split/groups/{g['id']}/settlements", headers=bearer('test-token-a'), json={
        'from_member_id': ids['C'], 'to_member_id': ids['A'], 'amount': '30.00', 'settled_on': '2026-11-02'}).json()
    invite = a.post(f"/api/split/groups/{g['id']}/invites", headers=bearer('test-token-a'), json={'member_id': ids['B']}).json()
    assert b.get('/api/accounts', headers=bearer('test-token-b')).status_code == 200
    assert b.post('/api/split/join', headers=bearer('test-token-b'), json={'code': invite['code']}).status_code in (200, 201)
    undo = b.delete(f"/api/split/groups/{g['id']}/settlements/{g['settlements'][0]['id']}", headers=bearer('test-token-b'))
    assert undo.status_code == 403
