# StalkMoney v0.10.3 — Compact Accounts + Edit Accounts

Built on top of the already-installed v0.10.2 Accounts quick-actions UI.

## Changes
- Remove the duplicate `Your accounts`, `MONEY / ACCOUNTS`, and marketing subtitle. The existing application shell's `Accounts` title remains.
- Put Add account and Transfer money actions in a small right-aligned toolbar.
- Shorten balance-card supporting text.
- Add **Edit** buttons on each account card, opening the existing-styled dialog with the record's current values.
- Add owner-scoped `PATCH /api/accounts/{account_id}` for name, type, and opening balance corrections.
- **Opening balance edits are blocked after any linked transaction or transfer**, so established ledger baselines can't be silently changed. Name/type edits remain available. No transfers or transactions are modified.
- Add `has_activity` to Account API responses so the UI shows the lock and explains it.
- No database migration.

## Before installing: keep a v0.10.2 checkpoint
Run from `~/projects/ginfinity`:

```bash
git add web/app/accounts/page.tsx web/app/accounts/accounts.module.css scripts/test_accounts_quick_actions_v102.py GINFINITY_ACCOUNTS_QUICK_ACTIONS_V102_INSTALL.md
git diff --cached --check && git commit -m "StalkMoney v0.10.2: Accounts quick actions" && git tag ginfinity-accounts-v102-20261020
```

If you have already saved v0.10.2, don't make a duplicate commit or tag.

## Install
Download `ginfinity-accounts-compact-edit-v103.zip` to Windows Downloads and run:

```bash
cd ~/projects/ginfinity
ZIP=$(find /mnt/c/Users/sayed/Downloads -maxdepth 1 -type f -iname 'ginfinity-accounts-compact-edit-v103*.zip' -print -quit)
if [ -n "$ZIP" ]; then
  unzip -o "$ZIP" -d . && \
  python scripts/test_accounts_edit_v103.py && \
  (cd web && npx tsc --noEmit) && \
  echo 'STALKMONEY v0.10.3 INSTALLED'
else
  echo 'DOWNLOAD THE ZIP FIRST'
fi
```

Because the backend account routes change, **restart the backend only if it isn't running with `--reload`**. Check `curl -s http://127.0.0.1:8002/openapi.json | grep -o '/api/accounts/{account_id}' | head` and the Accounts edit action. The Next.js dev server will normally reload frontend files.

## Verify
1. Open http://localhost:3000/accounts and refresh. You should only see the shell Accounts title, quick-action buttons, balance summary and account cards.
2. Click Edit on an account card. Change its name or type and save. Its balance and transfer history should remain.
3. For an account without any activity, the opening balance can be corrected. With linked transactions or transfers, it is locked and explains why.
4. Test Add account and Transfer money remain functional.

## Undo (return to the v0.10.2 checkpoint)
If you don't like the updated Accounts UI, **do not use `git reset --hard`**. Restore only these files from your v0.10.2 tag:

```bash
cd ~/projects/ginfinity
git restore --source ginfinity-accounts-v102-20261020 -- \
  backend/accounts_api.py web/app/accounts/page.tsx web/app/accounts/accounts.module.css \
  web/lib/api.ts web/lib/types.ts
```

If the rollback tag was not created, ask for help before reverting. The real database and existing account records remain untouched by installation.
