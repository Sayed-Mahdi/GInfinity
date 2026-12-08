"""TEST-ONLY API server for the audit scripts: the real StalkMoney API with Clerk checks replaced.

Any bearer token of the form ``user_<name>`` signs in as that test user. This is unsafe by design,
so it refuses to start unless GINFINITY_AUDIT_SERVER=1 is set AND the database contains no user
whose email is outside the ``@example.test`` test domain (i.e. never against real data).

Run from this folder:  GINFINITY_AUDIT_SERVER=1 POSTGRES_PASSWORD=... uvicorn audit_server:app --port 8003
"""
import os
import sys
from pathlib import Path

if os.environ.get('GINFINITY_AUDIT_SERVER') != '1':
    raise SystemExit('Refusing to start: set GINFINITY_AUDIT_SERVER=1 to run the TEST-ONLY audit server.')

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
os.environ.setdefault('GINFINITY_OWNER_CLERK_IDS', 'user_owner')
os.environ.setdefault('GINFINITY_ADMIN_CLERK_IDS', 'user_envadmin')
os.environ.setdefault('GINFINITY_DEVELOPER_CLERK_IDS', 'user_envdev')
# The audit scripts send hundreds of requests a minute from one address; lift the limits here only.
for _limit in ('IP', 'USER', 'HEAVY', 'STAFF_WRITES'):
    os.environ.setdefault(f'GINFINITY_RATE_LIMIT_{_limit}_PER_MIN' if _limit != 'STAFF_WRITES' else 'GINFINITY_RATE_LIMIT_STAFF_WRITES_PER_MIN', '100000')

from sqlalchemy import inspect, text  # noqa: E402
from backend import auth  # noqa: E402
from backend.database import engine  # noqa: E402

with engine.connect() as conn:
    if inspect(conn).has_table('users'):
        real = conn.execute(text("SELECT COUNT(*) FROM users WHERE email NOT LIKE '%@example.test' AND is_legacy = FALSE")).scalar_one()
        if real:
            raise SystemExit(f'Refusing to start: database has {real} non-test user(s). Use a throwaway database.')

auth.verify_clerk_token = lambda token: {'sub': token if token.startswith('user_') else 'user_e2e'}
auth.fetch_clerk_profile = lambda cid: (cid + '@example.test', 'Test ' + cid.removeprefix('user_'))

from backend.postgres_app import app  # noqa: E402,F401
