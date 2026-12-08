"""Remove the redundant topbar Budgets breadcrumb while preserving other routes.

Use only the exact known AppShell guard, so future versions never get overwritten.
"""
from pathlib import Path

shell = Path('web/components/app-shell.tsx')
if not shell.exists():
    raise SystemExit('ERROR: Run this from the StalkMoney repository root.')
text = shell.read_text(encoding='utf-8')
old = 'pathname !== "/accounts" && pathname !== "/transactions" && pathname !== "/g-suite"'
new = 'pathname !== "/accounts" && pathname !== "/transactions" && pathname !== "/g-suite" && pathname !== "/budgets"'
if new in text:
    print('PASS: Budgets breadcrumb already hidden (no change)')
elif text.count(old) == 1:
    shell.write_text(text.replace(old, new, 1), encoding='utf-8')
    print('PASS: Removed redundant Budgets breadcrumb; other topbar routes unchanged')
else:
    print('NOTICE: AppShell differs from the known layout; left unchanged to protect newer code.')
    print('Budgets still works. A duplicate topbar breadcrumb may be visible.')
