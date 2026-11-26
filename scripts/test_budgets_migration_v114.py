"""Isolated upgrade/downgrade test; does not access the live database."""
from pathlib import Path
import importlib.util
from sqlalchemy import create_engine, inspect, text
from alembic.migration import MigrationContext
from alembic.operations import Operations
module_path=Path('backend/migrations/versions/20261022_0017_budget_account_preferences.py')
spec=importlib.util.spec_from_file_location('budget_migration_v114', module_path)
module=importlib.util.module_from_spec(spec); spec.loader.exec_module(module)
assert module.revision=='20261022_0017' and module.down_revision=='20261022_0016'
engine=create_engine('sqlite+pysqlite:///:memory:')
with engine.begin() as conn:
    conn.execute(text('CREATE TABLE users (id INTEGER PRIMARY KEY)'))
    migration=MigrationContext.configure(conn)
    actual=Operations(migration)
    original=module.op
    module.op=actual
    try:
        module.upgrade()
        assert 'planning_budget_preferences' in inspect(conn).get_table_names()
        names={c['name'] for c in inspect(conn).get_columns('planning_budget_preferences')}
        assert {'user_id','selection_mode','selected_account_ids','include_unassigned','warning_threshold'}<=names
        module.downgrade()
        assert 'planning_budget_preferences' not in inspect(conn).get_table_names()
    finally:
        module.op=original
print('PASS: v0.11.4 migration upgrades and downgrades cleanly in isolated SQLite')
