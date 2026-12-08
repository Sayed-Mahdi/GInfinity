# StalkMoney v0.10.6 — Compact G Suite

This is a small, frontend-only visual update to the **G Suite hub**, using the approved compact black-and-silver design. It does not change G Suite modules, finances, authentication, backend APIs, PostgreSQL, G AI, or Voice Mode.

## Changed files

- `web/app/g-suite/page.tsx`: one G Suite heading; all six original navigation links; no subtitles, badges or availability counters; six compact tool cards.
- `web/app/g-suite/g-suite.module.css`: low-contrast infinity watermark in header, compact desktop grid, responsive 2/1-column layout, light/dark theme styling, keyboard focus, reduced-motion support.
- `web/components/app-shell.tsx`: suppresses the duplicate top-left `G Suite` breadcrumb on the `/g-suite` landing page, just as Accounts and Transactions do. Based on the app shell installed with v0.10.5; no other shell logic is modified.
- `scripts/test_gsuite_compact_v106.py`: structure and route regression check.

## Safety

**The v0.10.5 Transactions page has not been validated as a Git checkpoint yet**; a previous browser test reported `removeChild` at runtime. This G Suite patch is not a fix for that issue, does not modify Transactions, and must not be used as evidence that v0.10.5 has passed browser validation.

Your last confirmed Git checkpoint before this patch was `9b5c4f5` (`ginfinity-accounts-v104-20261020`). Keep working changes uncommitted until both the requested G Suite page and outstanding Transactions issue are tested.

## Install on Windows + WSL

Download `ginfinity-gsuite-compact-v106.zip` into `C:\Users\sayed\Downloads`. In WSL:

```bash
cd ~/projects/ginfinity
mkdir -p ~/ginfinity-backups
cp web/app/g-suite/page.tsx ~/ginfinity-backups/gsuite-v105-page-before-v106.tsx
cp web/app/g-suite/g-suite.module.css ~/ginfinity-backups/gsuite-v105-style-before-v106.css
cp web/components/app-shell.tsx ~/ginfinity-backups/app-shell-before-gsuite-v106.tsx

ZIP=$(find /mnt/c/Users/sayed/Downloads -maxdepth 1 -type f -iname 'ginfinity-gsuite-compact-v106*.zip' -print -quit)
if [ -n "$ZIP" ]; then
  unzip -o "$ZIP" -d . &&
  python scripts/test_gsuite_compact_v106.py &&
  (cd web && npx tsc --noEmit)
else
  echo "DOWNLOAD THE ZIP FIRST"
fi
```

If frontend is already running, refresh http://localhost:3000/g-suite with Ctrl+Shift+R. Otherwise:

```bash
cd ~/projects/ginfinity/web
npm run dev
```

Expected: one G Suite heading, a faint infinity watermark, and **six functional destination cards** (Import Statements, Subscriptions, Smart Receipts, Split Bills, Receipt Vault, Reimbursements). No marketing subtitle, counts, badges, or extra heading.

## Rollback of this UI change only

To undo just this patch while keeping Transactions v0.10.5 and other uncommitted work in place:

```bash
cd ~/projects/ginfinity
cp ~/ginfinity-backups/gsuite-v105-page-before-v106.tsx web/app/g-suite/page.tsx
cp ~/ginfinity-backups/gsuite-v105-style-before-v106.css web/app/g-suite/g-suite.module.css
cp ~/ginfinity-backups/app-shell-before-gsuite-v106.tsx web/components/app-shell.tsx
```

Do **not** run `git reset --hard` as a casual rollback: it would discard pending Transactions and other work.
