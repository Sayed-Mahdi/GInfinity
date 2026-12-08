# StalkMoney v0.3.1 — Black & Silver Layout Correction

This ZIP is a frontend-only design patch for your installed **StalkMoney v0.3 Silver UI**.
It replaces only:

- `web/app/page.tsx` — overview layout
- `web/components/app-shell.tsx` — sidebar/header presentation
- `web/app/globals.css` — black-and-silver theme refinements and responsive layout

It **does not modify PostgreSQL, FastAPI, migrations, or user transaction records**.

## Install on Ubuntu WSL

Leave FastAPI running on port 8002. You can stop the Next.js server with Ctrl+C while replacing the files.

```bash
cd ~/projects/ginfinity
mkdir -p ~/ginfinity-ui-v03-original/{app,components}
cp web/app/page.tsx ~/ginfinity-ui-v03-original/app/page.tsx
cp web/components/app-shell.tsx ~/ginfinity-ui-v03-original/components/app-shell.tsx
cp web/app/globals.css ~/ginfinity-ui-v03-original/app/globals.css
unzip -o /mnt/c/Users/sayed/Downloads/GInfinity_v0.3.1_Silver_Layout_Fix.zip -d .
cd web
npm run typecheck
npm run dev -- --port 3001
```

Visit `http://127.0.0.1:3001`. The desktop left sidebar is now visible, and the overview includes four compact metric cards, a silver spending trend, records-based insights, recent transactions, and accounts. The sun/moon button still switches between light and dark mode.

If Next.js is already watching source files, it may refresh automatically; do not launch a second server on the same port.

## Rollback the UI patch

From `~/projects/ginfinity`:

```bash
cp ~/ginfinity-ui-v03-original/app/page.tsx web/app/page.tsx
cp ~/ginfinity-ui-v03-original/components/app-shell.tsx web/components/app-shell.tsx
cp ~/ginfinity-ui-v03-original/app/globals.css web/app/globals.css
```

## Notes

- Spending trend uses actual monthly expense totals, and will be flat in months with no transactions.
- "Insights" are deterministic observations from your records, not live AI advice.
- "Tracked balances" are balances for linked accounts, not full net worth.
- No new backend API is required.
- Existing application is still a local prototype without user authentication.
