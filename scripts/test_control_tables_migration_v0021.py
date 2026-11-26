"""Isolated DDL check for migrations 0000, 0020 and 0021 (no live PostgreSQL needed).

0000 creates the pre-Alembic transactions table on an empty database; 0020/0021 create
the admin control-panel tables. Each must create what is missing, leave existing tables
(and their rows) untouched when run again, and accept the INSERTs the app performs.
"""
from pathlib import Path
import importlib.util
from sqlalchemy import create_engine, inspect, text
from alembic.runtime.migration import MigrationContext
from alembic.operations import Operations

root = Path(__file__).resolve().parents[1]
versions = root / 'backend/migrations/versions'


def load(name):
    spec = importlib.util.spec_from_file_location(name, versions / f'{name}.py')
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


base = load('20261019_0000_base_transactions')
first = load('20261020_0001_accounts')
access = load('20261126_0020_control_user_access')
panel = load('20261126_0021_control_panel_tables')
assert base.down_revision is None and first.down_revision == base.revision
assert access.down_revision == '20261023_0019' and panel.down_revision == access.revision

CONTROL = {'control_user_access', 'control_staff_roles', 'control_audit_events', 'control_support_cases',
           'control_support_notes', 'control_incidents', 'control_http_metrics'}

engine = create_engine('sqlite+pysqlite://')
with engine.begin() as conn:
    conn.exec_driver_sql('CREATE TABLE users (id INTEGER PRIMARY KEY, clerk_user_id TEXT)')
    conn.exec_driver_sql('INSERT INTO users (id, clerk_user_id) VALUES (1, \'user_a\'), (2, \'user_b\')')
    ops = Operations(MigrationContext.configure(conn))
    for module in (base, access, panel):
        module.op = ops
        module.upgrade()
    tables = set(inspect(conn).get_table_names())
    assert 'transactions' in tables and CONTROL <= tables, tables - CONTROL

    # The statements control_ops_api.py and control_request_metrics.py run (portable parts).
    conn.execute(text("INSERT INTO control_staff_roles (user_id, role, granted_by) VALUES (2, 'support', 1) "
                      "ON CONFLICT (user_id, role) DO NOTHING"))
    conn.execute(text("INSERT INTO control_staff_roles (user_id, role, granted_by) VALUES (2, 'support', 1) "
                      "ON CONFLICT (user_id, role) DO NOTHING"))
    conn.execute(text("INSERT INTO control_audit_events (actor_id, actor_clerk_id, action, target_type, target_id, summary) "
                      "VALUES (1, 'user_a', 'staff.grant', 'user', '2', 'support')"))
    case = conn.execute(text("INSERT INTO control_support_cases (user_id, subject, description, priority, status, created_by, updated_by) "
                             "VALUES (2, 'Import fails', 'Statement upload fails.', 'high', 'open', 1, 1) RETURNING id")).scalar_one()
    conn.execute(text("INSERT INTO control_support_notes (case_id, author_id, body) VALUES (:c, 1, 'Asked for a sample')"), {'c': case})
    conn.execute(text("INSERT INTO control_incidents (title, summary, severity, status, created_by, updated_by) "
                      "VALUES ('Slow imports', 'Imports are slow.', 'sev3', 'investigating', 1, 1)"))
    for _ in range(2):
        conn.execute(text("INSERT INTO control_http_metrics (bucket, route_group, method, status_class, requests, total_duration_ms, max_duration_ms) "
                          "VALUES ('2026-11-26 10:00:00', '/api/accounts', 'GET', '2xx', 1, 12.5, 12.5) "
                          "ON CONFLICT (bucket, route_group, method, status_class) DO UPDATE SET requests = control_http_metrics.requests + 1"))
    conn.execute(text("INSERT INTO control_user_access (user_id, suspended, reason, updated_by) VALUES (2, 1, 'Compromised', 1)"))
    assert conn.execute(text('SELECT COUNT(*) FROM control_staff_roles')).scalar_one() == 1
    assert conn.execute(text('SELECT requests FROM control_http_metrics')).scalar_one() == 2

    # Invalid values are rejected by the CHECK constraints.
    for bad in ("INSERT INTO control_staff_roles (user_id, role) VALUES (1, 'superuser')",
                "INSERT INTO control_incidents (title, summary, severity) VALUES ('x', 'y', 'sev9')"):
        try:
            with conn.begin_nested():
                conn.execute(text(bad))
        except Exception:
            pass
        else:
            raise AssertionError(f'CHECK constraint missing for: {bad}')

    # Running again (an existing database that already has these tables) keeps every row.
    before = {t: conn.execute(text(f'SELECT COUNT(*) FROM {t}')).scalar_one() for t in sorted(CONTROL)}
    for module in (base, access, panel):
        module.upgrade()
    after = {t: conn.execute(text(f'SELECT COUNT(*) FROM {t}')).scalar_one() for t in sorted(CONTROL)}
    assert before == after, (before, after)

print('PASS: base transactions table, 7 control-panel tables, app INSERTs, CHECK constraints, idempotent re-run keeps rows')
