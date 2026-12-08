cd ~/projects/ginfinity-v2
source .venv/bin/activate

python -m uvicorn backend.postgres_app:app \
  --reload \
  --host 127.0.0.1 \
  --port 8003# StalkMoney v0.10.4 — Accounts heading refinement

Small **visual-only follow-up** to the v0.10.4 Accounts update. It makes the Accounts heading match the user-provided reference: **one bold sans-serif title inside the main page, aligned with Transfer and Add account buttons, with a thin divider below**. Removes the duplicate top-bar breadcrumb on `/accounts` only.

## Scope

- `web/app/accounts/page.tsx` — replaces a screen-reader-only title with the visible, accessible `h1`, retaining all dialogs and API calls.
- `web/app/accounts/accounts.module.css` — tight, reference-matching title/action header; mobile stacking; keeps delete/edit/dialog styles.
- `web/components/app-shell.tsx` — hides the redundant top-bar Accounts breadcrumb only on `/accounts`, preserving search, profile, mobile menu, and other routes.
- `scripts/test_accounts_header_v104.py` — smoke/regression checks.

No API or database changes, and no change to balance math or account information. This update **assumes v0.10.4 Accounts delete support is already installed**. The previously saved v0.10.3 Git tag is the rollback point.

## Installation

Download the package into Windows Downloads. From VS Code WSL:

```bash
cd ~/projects/ginfinity
ZIP=$(find /mnt/c/Users/sayed/Downloads -maxdepth 1 -type f -iname 'ginfinity-accounts-header-v104*.zip' -print -quit)
if [ -n "$ZIP" ]; then
  unzip -o "$ZIP" -d . &&
  python scripts/test_accounts_header_v104.py &&
  python scripts/test_accounts_delete_v104.py &&
  (cd web && npx tsc --noEmit) &&
  echo 'ACCOUNTS HEADER UPDATE INSTALLED'
else
  echo 'DOWNLOAD THE ZIP FIRST'
fi
```

If your Next.js dev server is running, the styles should reload. Otherwise run `cd ~/projects/ginfinity/web && npm run dev`. Refresh `http://localhost:3000/accounts`.

After confirming both the header and Edit > Delete in the UI, save/tag v0.10.4 with Git as usual. Do not include untracked ZIP archives.
