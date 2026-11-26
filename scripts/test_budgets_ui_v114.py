"""Static smoke tests; frontend TypeScript should also be checked with npx tsc --noEmit."""
from pathlib import Path
page=Path('web/app/budgets/page.tsx').read_text()
css=Path('web/app/budgets/budgets.module.css').read_text()
client=Path('web/lib/budget-accounts-api.ts').read_text()
backend=Path('backend/planning_api.py').read_text()
models=Path('backend/planning_models.py').read_text()
migration=Path('backend/migrations/versions/20261022_0017_budget_account_preferences.py').read_text()
required_page=['Spending accounts','Add Account','Select Existing Account','Add Manually','Connect a Bank','Manage Spending Accounts','includeUnassigned','warning_threshold','selected_account_ids','Create & include account','Monthly Budget','Add Budget','Category Budgets','Spending outside budgets','Budget guide','not available yet','bank linking']
for v in required_page:
    assert v.lower() in page.lower(), f'Missing page feature: {v}'
for v in ['.accountChips','.manageForm','.manageAccountScroll','.choice','.addAccountButton','.settingRow','.progressTrack']:
    assert v in css, f'Missing CSS: {v}'
for v in ['/api/planning/budgets/settings','api.createAccount','api.accounts']:
    assert v in client, f'Missing API feature: {v}'
for v in ['def budget_settings_payload(', 'def update_budget_settings(', 'def budget_view(',"Transaction.account_id.in_(selected)",'Transaction.account_id.is_(None)','BudgetPreference','selected_account_ids']:
    assert v in backend, f'Missing budget backend: {v}'
assert 'class BudgetPreference(Base):' in models
assert "down_revision = '20261022_0016'" in migration
assert 'Connect your bank</strong>' not in page, 'Old bank banner still present'
print(f'PASS: v0.11.4 UI/API/backend checks ({len(required_page)+7+3+7+3} assertions)')
