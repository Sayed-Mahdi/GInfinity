"""Isolated DDL smoke test for v0.10.0. No access to live PostgreSQL."""
from pathlib import Path
import importlib.util
from sqlalchemy import create_engine, text
from alembic.runtime.migration import MigrationContext
from alembic.operations import Operations

root=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('migration_0013',root/'backend/migrations/versions/20261021_0013_financial_planning.py')
mod=importlib.util.module_from_spec(spec)
assert spec and spec.loader
spec.loader.exec_module(mod)
assert mod.revision=='20261021_0013' and mod.down_revision=='20261021_0012'
engine=create_engine('sqlite+pysqlite://')
with engine.begin() as conn:
    conn.exec_driver_sql('CREATE TABLE users (id INTEGER PRIMARY KEY)')
    original=mod.op
    mod.op=Operations(MigrationContext.configure(conn))
    try:
        mod.upgrade()
        tables={name for name, in conn.execute(text("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'planning_%'"))}
        assert len(tables)==5,tables
        mod.downgrade()
        remaining={name for name, in conn.execute(text("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'planning_%'"))}
        assert not remaining,remaining
    finally:mod.op=original
print('PASS: Alembic revision chain, five planning tables, reversible migration')
