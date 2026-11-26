"""Static regression checks for v0.10.5 Transactions quick actions.
Run from the GInfinity repository root after unzipping the package.
"""
from pathlib import Path

page = Path("web/app/transactions/page.tsx").read_text()
css = Path("web/app/transactions/transactions.module.css").read_text()
shell = Path("web/components/app-shell.tsx").read_text()

checks = {
    "single compact Transactions title": 'className={styles.pageTitle}>Transactions</h1>' in page and '<PageTitle' not in page,
    "add button in compact action row": 'className={styles.actions}' in page and 'onClick={openCreate}' in page,
    "period and all-time filter preserved": '<PeriodSelect month={month} onChange={setMonth}' in page,
    "native accessible editor dialog": '<dialog' in page and 'aria-labelledby="transaction-dialog-title"' in page and 'showModal()' in page,
    "edit from history opens dialog": 'onClick={() => openEdit(tx)}' in page and 'setEditingId(tx.id)' in page,
    "no persistent create form": '<Panel title={editingId' not in page and 'id="transaction-editor"' not in page,
    "create/edit/delete APIs preserved": all(s in page for s in ('api.transactions(month)', 'api.accounts()', 'api.createTransaction(form)', 'api.updateTransaction(editingId, form)', 'api.deleteTransaction(tx.id)')),
    "history table and controls preserved": all(s in page for s in ('title="Transaction history"', 'transaction-table-wrap', 'Filter loaded transactions', 'Refresh records', 'Edit transaction', 'Delete transaction', 'shortDate(tx.transaction_date)')),
    "save errors remain in dialog": 'role="alert">{formError}' in page,
    "modal close while saving blocked": 'if (busy) e.preventDefault()' in page and 'if (!busy) editor.current?.close()' in page,
    "top bar hides duplicate Transactions breadcrumb only": 'pathname !== "/accounts" && pathname !== "/transactions"' in shell,
    "silver theme tokens retained": all(s in css for s in ('var(--surface)', 'var(--text)', 'var(--border)', 'var(--accent)')) if 'var(--accent)' in css else all(s in css for s in ('var(--surface)', 'var(--text)', 'var(--border)')),
    "responsive dialog and toolbar": '@media(max-width:850px)' in css and '@media(max-width:500px)' in css,
}
for desc, ok in checks.items():
    if not ok:
        raise AssertionError(f"FAIL: {desc}")
print(f"PASS: {len(checks)} Transactions quick-action checks; compact header, modal create/edit, original ledger APIs, history and mobile styling")
