"""Create and reverse the notification migration in an isolated SQLite DB."""
from pathlib import Path
from datetime import datetime, timezone
import importlib.util
import sys
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.pool import StaticPool
from alembic.migration import MigrationContext
from alembic.operations import Operations

p=Path(__file__).resolve().parents[1]/'backend/migrations/versions/20261021_0014_split_notifications.py'
spec=importlib.util.spec_from_file_location('split_migration',p)
module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
assert module.down_revision=='20261021_0013'
engine=create_engine('sqlite+pysqlite://',poolclass=StaticPool)
with engine.begin() as conn:
    for sql in [
      'CREATE TABLE users (id INTEGER PRIMARY KEY)',
      'CREATE TABLE split_groups (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL)',
      'CREATE TABLE split_members (id INTEGER PRIMARY KEY, group_id INTEGER, user_id INTEGER)',
      'CREATE TABLE split_activity (id INTEGER PRIMARY KEY, group_id INTEGER)']:
        conn.execute(text(sql))
    conn.execute(text('INSERT INTO users(id) VALUES (1),(2)'))
    conn.execute(text('INSERT INTO split_groups(id,user_id) VALUES(11,1)'))
    conn.execute(text('INSERT INTO split_members(id,group_id,user_id) VALUES(100,11,1),(101,11,2)'))
    conn.execute(text('INSERT INTO split_activity(id,group_id) VALUES(5,11),(7,11)'))
    ctx=MigrationContext.configure(conn);module.op=Operations(ctx)
    module.upgrade()
    rows=conn.execute(text('SELECT user_id,cleared_through_activity_id FROM split_notification_cursors ORDER BY user_id')).all()
    assert rows==[(1,7),(2,7)],rows
    conn.execute(text('INSERT INTO split_activity(id,group_id) VALUES(8,11)'))
    assert conn.execute(text('SELECT COUNT(*) FROM split_activity')).scalar()==3
    module.downgrade()
    assert 'split_notification_cursors' not in inspect(conn).get_table_names()
print('PASS: Alembic v0014 creates notification cursors, backfills linked members, preserves audit, and reverses cleanly')
