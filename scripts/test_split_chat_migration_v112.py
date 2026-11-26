"""Upgrade/downgrade v0016 in isolated SQLite (never user's database)."""
import importlib.util
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent.parent))
from sqlalchemy import create_engine, MetaData, Table, Column, Integer, text, inspect
from alembic.migration import MigrationContext
from alembic.operations import Operations

p = Path(__file__).resolve().parents[1]/'backend/migrations/versions/20261022_0016_split_chat.py'
spec=importlib.util.spec_from_file_location('g_split_migration_0016',p)
mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod)
assert mod.revision=='20261022_0016' and mod.down_revision=='20261022_0015'
engine=create_engine('sqlite+pysqlite:///:memory:')
with engine.begin() as conn:
    base=MetaData()
    Table('users',base,Column('id',Integer,primary_key=True))
    Table('split_groups',base,Column('id',Integer,primary_key=True))
    base.create_all(conn)
    ops=Operations(MigrationContext.configure(conn))
    original=mod.op; mod.op=ops
    try:
        mod.upgrade()
        names=set(inspect(conn).get_table_names())
        assert {'split_chat_messages','split_chat_cursors'}.issubset(names)
        conn.execute(text("INSERT INTO users (id) VALUES (1), (2)"))
        conn.execute(text("INSERT INTO split_groups (id) VALUES (15)"))
        conn.execute(text("INSERT INTO split_chat_messages (group_id, sender_user_id, sender_name, body) VALUES (15,1,'Owner','Hello')"))
        conn.execute(text("INSERT INTO split_chat_cursors (group_id,user_id,last_read_message_id) VALUES (15,2,1)"))
        assert conn.execute(text('SELECT COUNT(*) FROM split_chat_messages')).scalar_one()==1
        mod.downgrade()
        names=set(inspect(conn).get_table_names())
        assert 'split_chat_messages' not in names and 'split_chat_cursors' not in names
    finally:mod.op=original
print('PASS: v0016 reversible migration; private group message and read cursor tables')
