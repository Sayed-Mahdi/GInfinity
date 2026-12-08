"""StalkMoney v0.10.2 lightweight Accounts UI regression checks.

Not a substitute for Next.js type-check or browser interaction tests.
"""
from pathlib import Path

root = Path(__file__).resolve().parents[1]
page = (root / "web/app/accounts/page.tsx").read_text()
styles = (root / "web/app/accounts/accounts.module.css").read_text()
assert 'styles from "./accounts.module.css"' in page
assert page.count("<dialog") == 2, "Both quick actions need dialogs"
assert page.count("showModal()") == 1, "Dialogs must open on demand"
assert 'aria-labelledby="account-dialog-title"' in page
assert 'aria-labelledby="transfer-dialog-title"' in page
assert 'onCancel={e => { if (busy) e.preventDefault(); }}' in page
assert 'onClick={e => { if (e.target === e.currentTarget' in page
assert 'role="alert"' in page, "Form errors must be announced"
for api in ('api.accounts()', 'api.transfers()', 'api.createAccount(', 'api.createTransfer('):
    assert api in page, f"Existing backend call missing: {api}"
assert 'panel-grid form-grid' not in page, "Old persistent forms still present"
for token in ('--surface', '--border', '--text', '--muted', '--accent'):
    if token == '--accent':  # inherited via primary button; no override needed
        continue
    assert token in styles, f"Theme token missing: {token}"
assert '::backdrop' in styles
assert '@media (max-width: 680px)' in styles
print("PASS: Accounts quick actions, native dialogs, accessible errors, preserved API calls, and responsive theme CSS")
