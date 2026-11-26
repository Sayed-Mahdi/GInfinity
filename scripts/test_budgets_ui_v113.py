"""Offline structural regression tests: no user data or network required."""
from pathlib import Path
import re

page = Path('web/app/budgets/page.tsx').read_text(encoding='utf-8')
css = Path('web/app/budgets/budgets.module.css').read_text(encoding='utf-8')
api_file = Path('web/lib/api.ts').read_text(encoding='utf-8')
checks = {
    'single Budgets title': page.count('<h1>Budgets</h1>') == 1,
    'month selector': 'type="month"' in page,
    'compact create action': 'Add Budget' in page,
    'create/edit modal': 'budgetDialog.current?.showModal()' in page and 'Edit Budget' in page,
    'no permanent creation panel': 'New category budget' not in page,
    'edit control': 'Edit ${row.category} budget' in page,
    'delete with confirmation': 'window.confirm(' in page and 'budgetsApi.remove(' in page,
    'existing budget APIs preserved': all(f'budgetsApi.{f}' in page for f in ('list(', 'create(', 'update(', 'remove(')),
    'shared budgets APIs exist': all(f'{f}:' in api_file for f in ('list', 'create', 'update', 'remove')),
    'existing category spend semantics': 'row.spent' in page and 'row.remaining' in page,
    'alert state': 'row.status === "over"' in page and 'row.status === "warning"' in page,
    'clamped progress': 'Math.min(100, Math.max(0, Number(row.utilization)))' in page,
    'unbudgeted spending separate': 'data?.unbudgeted_spending' in page,
    'bank button does not pretend to connect': 'Real bank linking is not active yet' in page and '/imports' in page,
    'sandbox test banks are not presented as counted': 'Sandbox test banks' in page and 'not included in budgets' in page,
    'help guide': 'guideDialog.current?.showModal()' in page,
    'native popup overlay': '<dialog ref={budgetDialog}' in page and '.dialog::backdrop' in css,
    'no backend writes': 'fetch(' not in page and 'postgres_app' not in page,
    'scoped CSS module': 'budgets.module.css' in page,
    'adaptive metrics': '@media(max-width:1100px)' in css,
    'mobile layout': '@media(max-width:700px)' in css,
    'light mode': ':global(:root[data-theme="light"])' in css,
    'accessibility labels': 'aria-label="Budget month"' in page and 'role="progressbar"' in page,
}
for name, ok in checks.items():
    if not ok:
        raise SystemExit(f'FAIL: {name}')
print(f'PASS: {len(checks)} compact Budgets checks — create/edit/delete dialogs, warning bars, unbudgeted totals, guide, safe bank placeholder, responsive theme')
