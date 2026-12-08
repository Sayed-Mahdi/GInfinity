# StalkMoney v0.10.2 — Accounts Quick Actions

This is an Accounts-page-only UI update. It does not change G Budgets,
G Goals, G Investments, G Suite, G AI, Voice Mode, backend API, database,
or the underlying account / transfer calculations.

## Changes
- Replaces two permanently expanded forms with **Add account** and **Transfer money** buttons beside the page heading.
- Opens one native, keyboard-accessible modal at a time; Escape, Cancel, close icon and the backdrop close it.
- Preserves existing validation, overdraft warning and transfer-history refresh.
- Shows form errors inside the modal and a confirmation on the Accounts page.
- Uses existing light/dark theme tokens; responsive layout.
- Transfer action is unavailable until at least two accounts exist.

## Install
1. Save a clean Git checkpoint. The prior v0.10.0 commit/tag is `c38d852`; v0.10.1 styles may still be unstaged.
2. Download this ZIP in Windows Downloads.
3. From `~/projects/ginfinity`, run:

```bash
unzip -o '/mnt/c/Users/sayed/Downloads/ginfinity-accounts-quick-actions-v102.zip' -d .
```

(If your browser renamed it with `(1)`, use the actual filename.)

4. With the development servers already running, reload `http://localhost:3000/accounts`.
5. Verify: open and cancel each modal, create a test account and transfer,
   test invalid form inputs, and confirm account balances/history refresh.
6. Verify TypeScript with `cd ~/projects/ginfinity/web && npx tsc --noEmit`.
7. Commit when UI is approved. Do not stage `*.zip`, `.env` or database backups.

No Alembic migration required.
