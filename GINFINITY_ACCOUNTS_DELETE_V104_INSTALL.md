# StalkMoney v0.10.4 — Accounts delete + header adjustment

This update builds directly on **v0.10.3**. No migrations.

## Changes
- A **Delete account** button in the **Edit account** dialog, with a second explicit confirmation including the name and recorded balance. Deletion is allowed only if the account has **no linked transactions, transfers, or imported statement records**. This check is enforced in the API as well as the UI; requests for another user's account return HTTP 404.
- A slightly larger and slightly lower Accounts breadcrumb in the shared top bar **only on /accounts**; the rest of the application top bar is unchanged.
- All existing account create/edit/transfer logic remains intact.

## Contents
- `backend/accounts_api.py` — guarded owner-scoped `DELETE /api/accounts/{id}`
- `web/lib/api.ts` — typed delete action
- `web/app/accounts/page.tsx` — delete/confirm controls
- `web/app/accounts/accounts.module.css` — matching dark/light styles
- `web/components/app-shell.tsx` — route-scoped title typography
- `scripts/test_accounts_delete_v104.py` — isolated backend + UI checks

## Backup and installation

1. Save the working v0.10.3 revision first. Only stage files modified by v0.10.3:

   ```bash
   cd ~/projects/ginfinity
   git add backend/accounts_api.py web/app/accounts/page.tsx web/app/accounts/accounts.module.css web/lib/api.ts web/lib/types.ts scripts/test_accounts_edit_v103.py GINFINITY_ACCOUNTS_COMPACT_EDIT_V103_INSTALL.md
   git diff --cached --check && git commit -m "StalkMoney v0.10.3: Compact accounts and editing" && git tag ginfinity-accounts-v103-20261020
   ```

2. Before testing deletion, back up the current PostgreSQL database; the prior backup may not reflect recently edited balances:

   ```bash
   cd ~/projects/ginfinity
   umask 077
   set -o pipefail
   mkdir -p ~/ginfinity-backups
   BACKUP="$HOME/ginfinity-backups/before-accounts-delete-v104-$(date +%Y%m%d-%H%M%S).dump"
   docker compose exec -T postgres sh -c 'exec pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$BACKUP" && \
   docker compose exec -T postgres pg_restore -l < "$BACKUP" > /dev/null && echo "DATABASE BACKUP VERIFIED: $BACKUP"
   ```

3. Download ZIP into Windows Downloads, install into repo root, verify:

   ```bash
   cd ~/projects/ginfinity
   ZIP=$(find /mnt/c/Users/sayed/Downloads -maxdepth 1 -type f -iname 'ginfinity-accounts-delete-v104*.zip' -print -quit)
   if [ -n "$ZIP" ]; then
     unzip -o "$ZIP" -d . && python scripts/test_accounts_delete_v104.py && python scripts/test_accounts_edit_v103.py && (cd web && npx tsc --noEmit)
   else
     echo "DOWNLOAD THE ZIP FIRST"
   fi
   ```

4. Backend: If running with `uvicorn --reload`, allow it to reload. If stopped, run backend on port 8002. Frontend: `cd ~/projects/ginfinity/web && npm run dev` only if not already running. Open `http://localhost:3000/accounts` and refresh.

5. Test with a disposable account named **Temporary Test** and opening balance **$0**. Open Edit, select Delete account, then confirm. Verify that existing real accounts were untouched. Try Edit > Delete on an account with transaction/transfer history; the app should decline.

6. Only if satisfied, commit/tag v0.10.4. Your v0.10.3 Git tag remains the return point for the previous design.

## Notes
A manually entered opening balance on an unused account is included in the total balance. Deleting that unused account removes its displayed balance; it is not a real bank transaction and cannot be undone through the application. Accounts with existing financial history cannot be deleted in this version; rename instead.
