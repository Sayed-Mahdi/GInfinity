"""Idempotent integration into existing v0.10.9+ source. Run after extracting archive."""
from pathlib import Path
root = Path(__file__).resolve().parents[1]
file = root/'backend/postgres_app.py'
s = file.read_text()
import_line = 'from backend.manual_subscriptions_api import router as manual_subscriptions_router'
if import_line not in s:
    idx = s.find('from backend.subscriptions_api import')
    if idx < 0: raise SystemExit('ERROR: Cannot locate existing subscriptions router; nothing changed.')
    s = s[:idx] + import_line + '\n' + s[idx:]
if 'app.include_router(manual_subscriptions_router)' not in s:
    line = 'app.include_router(subscriptions_router)'
    if line not in s: raise SystemExit('ERROR: Cannot locate subscriptions mount; nothing changed.')
    s = s.replace(line,line + '\napp.include_router(manual_subscriptions_router)',1)
file.write_text(s)
f = root/'backend/migrations/env.py'
s=f.read_text()
if 'import backend.manual_subscription_models' not in s:
    anchor = 'import backend.subscription_models'
    if anchor not in s: raise SystemExit('ERROR: Cannot locate subscription ORM import')
    i=s.index(anchor)
    s=s[:i]+'import backend.manual_subscription_models  # noqa: F401\n'+s[i:]
    f.write_text(s)
print('PASS: Backend router and migration metadata integrated without overwriting existing features')
