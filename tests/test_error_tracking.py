"""Unhandled backend errors are grouped, scrubbed and visible to developers (ADM-03)."""
import importlib.util
from pathlib import Path

from fastapi.testclient import TestClient
from sqlalchemy import text

from backend import error_tracking
from backend.postgres_app import app
from test_audit_2026_11 import create_control_tables
from test_v04 import bearer, fixture_app  # noqa: F401  (pytest fixture reuse)

SECRET_MESSAGE = ("payment failed for jane.doe@example.com card 4111111111111111 "
                  "\n[SQL: UPDATE accounts SET balance=%(b)s]\n[parameters: {'b': 98765.43}]")


def create_error_table(engine):
    path = Path(__file__).resolve().parents[1] / 'backend/migrations/versions/20261127_0022_control_error_groups.py'
    spec = importlib.util.spec_from_file_location('migration_0022', path)
    module = importlib.util.module_from_spec(spec); spec.loader.exec_module(module)
    from alembic.migration import MigrationContext
    from alembic.operations import Operations
    with engine.begin() as conn:
        module.op = Operations(MigrationContext.configure(conn))
        module.upgrade()


def test_scrub_removes_personal_and_financial_values():
    cleaned = error_tracking.scrub(SECRET_MESSAGE)
    assert 'jane.doe' not in cleaned and '4111' not in cleaned and '98765' not in cleaned and 'SQL' not in cleaned
    assert cleaned.startswith('payment failed for <email> card <n>')


def test_unhandled_errors_are_grouped_counted_and_listed(fixture_app, monkeypatch):
    a, _, engine = fixture_app
    create_control_tables(engine)
    create_error_table(engine)
    monkeypatch.setattr(error_tracking, 'engine', engine)
    sent = []
    monkeypatch.setenv('GINFINITY_ALERT_WEBHOOK_URL', 'https://hooks.example.com/test')
    monkeypatch.setattr(error_tracking, '_alert', lambda message: sent.append(message))

    def broken():
        raise RuntimeError(SECRET_MESSAGE)
    app.add_api_route('/api/summary/broken-for-test', broken, methods=['GET'])
    try:
        with TestClient(app, raise_server_exceptions=False) as client:
            for _ in range(3):
                assert client.get('/api/summary/broken-for-test').status_code == 500
    finally:
        app.router.routes[:] = [r for r in app.router.routes if getattr(r, 'path', '') != '/api/summary/broken-for-test']

    with engine.connect() as conn:
        rows = conn.execute(text('SELECT error_type, message, route_group, occurrences, stack FROM control_error_groups')).all()
    assert len(rows) == 1
    error_type, message, route, count, stack = rows[0]
    assert error_type == 'builtins.RuntimeError' and route == '/api/summary' and count == 3
    assert 'jane.doe' not in message and '98765' not in message and '4111' not in message
    assert 'test_error_tracking.py' in stack and 'broken' in stack
    assert len(sent) == 1 and 'New error' in sent[0] and 'jane' not in sent[0]  # one alert per new group

    # Developers see it; customers do not.
    monkeypatch.setenv('GINFINITY_DEVELOPER_CLERK_IDS', 'user_a')
    listed = a.get('/api/control/ops/developer/errors', headers=bearer('test-token-a'))
    assert listed.status_code == 200 and listed.json()['open'] == 1
    assert a.get('/api/control/ops/developer/errors', headers=bearer('test-token-b')).status_code == 403


def test_error_tracking_never_breaks_a_request(monkeypatch):
    class Boom:
        def begin(self):
            raise OSError('database down')
    monkeypatch.setattr(error_tracking, 'engine', Boom())
    error_tracking.record(ValueError('x'), 'GET', '/api/summary')  # must not raise
