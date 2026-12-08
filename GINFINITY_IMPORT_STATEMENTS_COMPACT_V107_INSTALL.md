# StalkMoney v0.10.7 — Import Statements Quick Actions

Frontend-only UI update. Keeps the existing `/imports` route, account selection, CSV parsing backend, signed amount choice, preview verification, duplicate and suspect-transfer protection, category edits, explicit selection, and commit endpoint.

## Changed files

- `web/app/imports/page.tsx` — new compact page, "Upload Statement" native dialog, "Import guide" text-link dialog, original preview / approval table.
- `web/app/imports/imports.module.css` — responsive light/dark shared-token styling.
- `web/components/app-shell.tsx` — extends v0.10.6 app-shell with one breadcrumb condition for `/imports` only.
- `scripts/test_imports_compact_v107.py` — offline consistency checks.

No backend, schema, migrations, packages, or existing account balances are modified.

**Important:** This update is based on the v0.10.6 app-shell and v0.9.5 Import Statements component (the existing user screenshot matches the original component). If you've changed the app-shell manually after v0.10.6, review the ZIP's `web/components/app-shell.tsx` first to avoid overwriting those changes. This package does not include a Transactions fix; do not commit a version with the known v0.10.5 Transactions runtime problem until resolved.

## Installation in WSL

From `~/projects/ginfinity`, back up the three UI files and install the ZIP (adjust the file name if Windows renames it):

```bash
cd ~/projects/ginfinity
mkdir -p ~/ginfinity-backups
BKP="$HOME/ginfinity-backups/imports-before-v107-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$BKP"
cp web/app/imports/page.tsx "$BKP/page.tsx"
cp web/components/app-shell.tsx "$BKP/app-shell.tsx"
[ ! -f web/app/imports/imports.module.css ] || cp web/app/imports/imports.module.css "$BKP/imports.module.css"

ZIP=$(find /mnt/c/Users/sayed/Downloads -maxdepth 1 -type f -iname 'ginfinity-import-statements-compact-v107*.zip' -print -quit)
if [ -n "$ZIP" ]; then
  unzip -o "$ZIP" -d . && python scripts/test_imports_compact_v107.py && (cd web && npx tsc --noEmit)
else
  echo 'Please download the ZIP first'
fi
```

If the frontend is not running, start it using `cd ~/projects/ginfinity/web && npm run dev` (do not start a second instance if it's already running). The running backend on port 8002 can stay up.

Open `http://localhost:3000/imports` and hard refresh. Check: Import guide opens/closes; Upload Statement opens/closes; selecting an account and a CSV previews rows; suspicious/duplicate/invalid rows remain unselected; commit requires explicit selection; successful import yields confirmation. For testing without changing the ledger, preview a CSV and **do not click Import**.

Rollback without affecting transactions: copy `$BKP/page.tsx` and `$BKP/app-shell.tsx` back to their locations, and delete the new `web/app/imports/imports.module.css` only if it did not exist before. No database rollback is needed.
