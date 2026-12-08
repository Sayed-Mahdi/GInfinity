"""Backup + restore drill for StalkMoney's PostgreSQL database (ADM-07).

Takes a backup of SOURCE with pg_dump, restores it into a NEW scratch database, and proves the
copy is complete: identical row count and content checksum for every table, same migration
version. The source is only read. The scratch database must not already exist (the script
never overwrites anything) and is dropped afterwards unless --keep is given.

    python scripts/ops/restore_drill.py --source "postgresql://user:pass@host:5432/ginfinity" \
        --scratch ginfinity_restore_drill [--keep] [--dump-file backup.dump]

Needs pg_dump / pg_restore / psql of the server's major version on PATH (or PG_BIN=/path/to/bin).
See docs/operations/BACKUP_AND_RESTORE.md.
"""
from __future__ import annotations

import argparse
import hashlib
import os
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit

import psycopg


def tool(name: str) -> str:
    folder = os.environ.get('PG_BIN')
    return str(Path(folder) / name) if folder else name


def with_db(url: str, dbname: str) -> str:
    parts = urlsplit(url)
    return urlunsplit((parts.scheme, parts.netloc, '/' + dbname, parts.query, parts.fragment))


def fingerprint(url: str) -> dict[str, tuple[int, str]]:
    with psycopg.connect(url) as conn:
        tables = [t for (t,) in conn.execute("SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY 1")]
        result = {}
        for t in tables:
            rows = conn.execute(f'SELECT * FROM "{t}"').fetchall()
            digest = hashlib.sha256(repr(sorted(map(repr, rows))).encode()).hexdigest()[:16]
            result[t] = (len(rows), digest)
        return result


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--source', required=True, help='postgresql:// URL of the database to back up (read only)')
    parser.add_argument('--scratch', default='ginfinity_restore_drill', help='NEW database name to restore into')
    parser.add_argument('--dump-file', help='keep the backup at this path (default: temporary file)')
    parser.add_argument('--keep', action='store_true', help='keep the scratch database after the drill')
    args = parser.parse_args()
    source = args.source.replace('postgresql+psycopg://', 'postgresql://')
    if urlsplit(source).path.strip('/') == args.scratch:
        sys.exit('The scratch database must differ from the source.')
    admin = with_db(source, 'postgres')
    scratch = with_db(source, args.scratch)
    with psycopg.connect(admin, autocommit=True) as conn:
        if conn.execute('SELECT 1 FROM pg_database WHERE datname = %s', (args.scratch,)).fetchone():
            sys.exit(f'Refusing: database "{args.scratch}" already exists. Choose a new --scratch name.')

    dump = Path(args.dump_file) if args.dump_file else Path(tempfile.mkdtemp()) / 'ginfinity.dump'
    started = time.monotonic()
    print(f'1. Backing up source with pg_dump -> {dump}')
    subprocess.run([tool('pg_dump'), '--format=custom', '--no-owner', '--no-privileges', f'--file={dump}', source], check=True)
    print(f'   {dump.stat().st_size / 1024:.0f} KiB in {time.monotonic() - started:.1f}s')
    before = fingerprint(source)

    print(f'2. Restoring into new database "{args.scratch}"')
    with psycopg.connect(admin, autocommit=True) as conn:
        conn.execute(f'CREATE DATABASE "{args.scratch}"')
    try:
        started = time.monotonic()
        subprocess.run([tool('pg_restore'), '--no-owner', '--no-privileges', '--exit-on-error', f'--dbname={scratch}', str(dump)], check=True)
        print(f'   restored in {time.monotonic() - started:.1f}s')

        print('3. Comparing every table (row count + content checksum)')
        after = fingerprint(scratch)
        problems = [f'{t}: source {before.get(t)} vs restored {after.get(t)}'
                    for t in sorted(set(before) | set(after)) if before.get(t) != after.get(t)]
        rows = sum(count for count, _ in before.values())
        with psycopg.connect(scratch) as conn:
            version = conn.execute('SELECT version_num FROM alembic_version').fetchone()[0]
        print(f'   {len(before)} tables, {rows} rows, migration {version}')
        if problems:
            print('FAIL: restored copy differs:\n  ' + '\n  '.join(problems))
            return 1
        print('PASS: the restored database is identical to the source.')
        return 0
    finally:
        if not args.keep:
            with psycopg.connect(admin, autocommit=True) as conn:
                conn.execute(f'DROP DATABASE IF EXISTS "{args.scratch}" WITH (FORCE)')
            print(f'   scratch database "{args.scratch}" dropped')


if __name__ == '__main__':
    raise SystemExit(main())
