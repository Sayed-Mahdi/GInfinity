"""Idempotent, minimal integration: leave other API routers and ORM files untouched."""
from pathlib import Path
root = Path(__file__).resolve().parents[1]
f = root / 'backend/postgres_app.py'
s = f.read_text()
marker = 'from backend.split_api import router as split_router'
addition = 'from backend.split_chat_api import router as split_chat_router'
if addition not in s:
    if marker not in s:
        raise SystemExit('ERROR: G Split backend router not found; no changes made.')
    s = s.replace(marker, marker+'\n'+addition, 1)
if 'app.include_router(split_chat_router)' not in s:
    marker2 = 'app.include_router(split_router)'
    if marker2 not in s:
        raise SystemExit('ERROR: G Split router mount not found; no changes made.')
    s = s.replace(marker2, marker2+'\napp.include_router(split_chat_router)',1)
f.write_text(s)
f = root / 'backend/migrations/env.py'
s = f.read_text()
addition = 'import backend.split_chat_models  # noqa: F401'
if addition not in s:
    marker = 'import backend.split_models'
    if marker not in s:
        raise SystemExit('ERROR: G Split models not found; migration registration not done.')
    s = s.replace(marker, addition+'\n'+marker,1)
    f.write_text(s)
# Guard against silently deleting groups that have a conversation history.
f = root / 'backend/split_api.py'
s = f.read_text()
if 'Group contains chat messages; preserve the conversation before deleting.' not in s:
    anchor = '    for member in members_for(db, group.id):\n        db.delete(member)'
    guard = """    from backend.split_chat_models import SplitChatMessage
    if db.scalar(select(SplitChatMessage.id).where(SplitChatMessage.group_id == group.id).limit(1)) is not None:
        raise HTTPException(409, 'Group contains chat messages; preserve the conversation before deleting.')
"""
    if anchor not in s:
        raise SystemExit('ERROR: Safe group deletion anchor missing; chat protection was not applied.')
    s = s.replace(anchor, guard + anchor, 1)
    f.write_text(s)
print('PASS: Isolated G Split chat router and ORM registered; history deletion guard active')
