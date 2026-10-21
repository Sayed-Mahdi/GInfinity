"""GInfinity v0.10.4 Accounts-header hotfix smoke test (no database changes)."""
from pathlib import Path

root = Path(__file__).resolve().parents[1]
page = (root / 'web/app/accounts/page.tsx').read_text()
css = (root / 'web/app/accounts/accounts.module.css').read_text()
shell = (root / 'web/components/app-shell.tsx').read_text()

assert '<h1 className={styles.pageTitle}>Accounts</h1>' in page, 'Accounts heading is not visible in content toolbar'
assert 'className={styles.srOnly}>Accounts</h1>' not in page, 'Old hidden heading remains'
assert 'justify-content: space-between;' in css, 'Toolbar title/actions layout is missing'
assert 'border-bottom: 1px solid var(--border-light);' in css, 'Missing subtle divider'
assert '.pageTitle {' in css and 'font-weight: 650;' in css, 'Missing screenshot-inspired bold sans-serif title'
assert 'pathname !== "/accounts" && <span className="breadcrumb"' in shell, 'Duplicate Accounts topbar breadcrumb'
assert 'pathname === "/accounts" ? { fontSize: "21px"' not in shell
for token in ('openCreateAccount', 'openEditAccount', 'deleteAccount', 'createTransfer', 'confirmDelete', 'api.deleteAccount', 'api.updateAccount', 'api.createTransfer'):
    assert token in page, f'Missing existing Account feature: {token}'
for token in ('.dialog {', '.deleteButton, .confirmDeleteButton', '@media (max-width: 680px)', 'flex-direction: column'):
    assert token in css, f'Missing dialog/delete/mobile styling: {token}'
try:
    import tinycss2
except ImportError:
    pass
else:
    parsed = tinycss2.parse_stylesheet(css, skip_whitespace=True, skip_comments=True)
    errors = [item for item in parsed if item.type == 'error']
    assert not errors, f'CSS parsing errors: {errors}'
print('PASS: reference-style Accounts title, same-row actions, divider, no duplicate breadcrumb, responsive layout, and existing edit/delete/transfer controls')
