"""Lightweight source validation; run full migration/API/TypeScript checks separately."""
from pathlib import Path
r=Path(__file__).resolve().parents[1]
api=(r/'backend/manual_subscriptions_api.py').read_text()
page=(r/'web/app/subscriptions/page.tsx').read_text()
model=(r/'backend/manual_subscription_models.py').read_text()
migration=(r/'backend/migrations/versions/20261022_0015_manual_subscriptions.py').read_text()
for target in ('@router.get("")','@router.post(""','@router.put("/{id}")','@router.delete("/{id}")','ManualInput','owned(db, user.id, id)'):
 assert target in api,target
for target in ('user_id','amount > 0','ManualSubscription','next_due'):
 assert target in model,target
for target in ('Connect bank','Add manually','Not a subscription','/api/manual-subscriptions','/api/subscriptions/','Edit subscription','Delete','Monthly estimate','No transaction created','bank connectivity is not enabled'):
 assert target.lower() in page.lower(),target
assert "down_revision = '20261021_0014'" in migration
assert 'app.include_router(manual_subscriptions_router)' in (r/'backend/postgres_app.py').read_text()
assert 'import backend.manual_subscription_models' in (r/'backend/migrations/env.py').read_text()
print('PASS: manual CRUD, owner scoping, migration chain, detection actions, compact UI and bank connection disclaimer')
