# StalkMoney v0.10.5 — Compact Transactions + Quick Add/Edit

Scope: visual / workflow changes to Transactions only. **No new backend endpoints, no database migration, no data changes.**

## Features
- Single **Transactions** heading, black-and-silver style matching v0.10.4 Accounts.
- Period selector and **Add transaction** button beside heading; thin divider underneath.
- New transaction form opens in an accessible, native dialog, rather than occupying the top half of the page.
- Existing transaction history table, per-record Edit / Delete controls, month filters, search, and refresh remain available.
- Editing a transaction opens the **same dialog**, populated with its recorded data.
- Dialog displays API errors without closing. Buttons are disabled while a save is processing.
- Desktop / mobile layout and light / dark themes retained.
- Duplicate Transactions breadcrumb in top navigation removed (global search and user/theme controls remain).

## First: save v0.10.4 in Git
Before applying this ZIP, checkpoint currently installed v0.10.4 Account improvements, including both the deletion and header patches.

## Install
1. Unzip the package **into the project root** (`~/projects/ginfinity`).
2. In WSL from that root:
   ```bash
   python scripts/test_transactions_quick_actions_v105.py
   cd web && npx tsc --noEmit
   ```
3. Frontend running already? Refresh `http://localhost:3000/transactions` (Ctrl+Shift+R). Otherwise from `web` run `npm run dev`. Backend need not restart.
4. Click **Add transaction**, verify fields, Cancel / reopen. Try **Edit** on an existing record and close without saving to ensure it's unchanged. Check month / all-time and search still work. If you want to test saving, use a temporary known test transaction, then delete it.
5. Once visually approved, save v0.10.5 in Git.

## Changed files
- `web/app/transactions/page.tsx` (updated)
- `web/app/transactions/transactions.module.css` (new)
- `web/components/app-shell.tsx` (targeted breadcrumb check)
- `scripts/test_transactions_quick_actions_v105.py` (new)
- this document (new)

Backout: Restore the previous commit/tag via Git after safeguarding any later unrelated changes. No database restore is needed for this UI-only patch.
