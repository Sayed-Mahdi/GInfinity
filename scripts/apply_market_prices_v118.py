"""Idempotently register the v0.11.8 read-only market price router."""
from pathlib import Path

app = Path('backend/postgres_app.py')
api = Path('backend/market_prices_api.py')
page = Path('web/app/investments/page.tsx')
if not all(path.is_file() for path in (app, api, page)):
    raise SystemExit('STOP: incomplete v0.11.8 files or wrong project directory.')
text = app.read_text()
import_line = 'from backend.market_prices_api import router as market_prices_router'
include_line = 'app.include_router(market_prices_router)'
anchor_import = 'from backend.planning_api import router as planning_router'
anchor_include = 'app.include_router(planning_router)'
if (import_line in text) != (include_line in text):
    raise SystemExit('STOP: partial market router registration found. Check backend/postgres_app.py manually.')
if import_line not in text:
    if text.count(anchor_import) != 1 or text.count(anchor_include) != 1:
        raise SystemExit('STOP: unexpected postgres_app.py; no changes were made.')
    text = text.replace(anchor_import, anchor_import + '\n' + import_line)
    text = text.replace(anchor_include, anchor_include + '\n' + include_line)
    app.write_text(text)
    print('PASS: Registered authenticated read-only market prices router')
else:
    print('PASS: Market prices router already registered')
assert text.count(import_line) == 1
assert text.count(include_line) == 1
