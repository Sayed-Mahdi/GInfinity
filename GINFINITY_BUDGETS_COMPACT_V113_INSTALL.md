# StalkMoney v0.11.3 — Compact Budgets UI

This patch updates the Budgets page only. It does **not** overwrite `web/lib/api.ts`, backend code, database migrations, Goals, Investments, G Suite, Subscriptions, or other recent features.

## Features

- One compact **Budgets** heading with month selector and Add Budget button.
- Full-width category budgets; spending, limits, progress bars, edit actions, and over-budget indicators.
- Centered **Add / Edit Budget** dialog, including guarded **Delete budget** confirmation.
- Search budgets by category.
- Four compact totals: allocation, budgeted spending, remaining, and categories needing attention.
- Separately displays posted expenses outside configured categories.
- **Budget guide** in a popup, with the existing accounting rules.
- **Connect bank** informational dialog, including a link to Import Statements. **Live bank linking is not yet implemented.**
- Uses only the existing `budgetsApi` calls and the existing budgeting schema; no migrations are required.

## Installation (from WSL)

1. Before overwriting, save your pending work using Git or make a code backup. See the command below; it does not modify source code.
2. Download the ZIP into Windows Downloads.
3. Run:

```bash
cd ~/projects/ginfinity
mkdir -p ~/ginfinity-backups
SAFE_DIR="$HOME/ginfinity-backups/budgets-before-v113-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$SAFE_DIR"
cp web/app/budgets/page.tsx "$SAFE_DIR/budgets-page.tsx"
cp web/components/app-shell.tsx "$SAFE_DIR/app-shell.tsx"

ZIP=$(find /mnt/c/Users/sayed/Downloads -maxdepth 1 -type f \
  -iname 'ginfinity-budgets-compact-v113*.zip' -print -quit)
if [ -z "$ZIP" ]; then echo "ZIP NOT FOUND"; else
  unzip -o "$ZIP" -d . &&
  python scripts/apply_budgets_header_v113.py &&
  python scripts/test_budgets_ui_v113.py &&
  (cd web && npx tsc --noEmit)
fi
```

4. If the frontend is not already running, use `cd ~/projects/ginfinity/web && npm run dev`. Open `http://localhost:3000/budgets`.
5. Verify month switching, Create, Edit, and Delete with disposable *budget* records only. Do not delete real records for testing. Check Budget guide and Connect (informational only).
6. When you approve the appearance, stage **only** the changed budget files, header adjustment and tests; then commit and tag after reviewing `git status`.

## Rollback

Copy `budgets-page.tsx` and `app-shell.tsx` from `$SAFE_DIR` to their source paths, remove the newly added `budgets.module.css` if not otherwise modified, and restart the frontend. Do **not** run a database restore for this UI-only patch.

## Important

- Transactions and bank balances are not modified by Budgets actions.
- On-page warnings at 80% or over budget are **not** push notifications.
- The Bank Connect control is not connected to Plaid or a real financial institution yet.
- No live bank credentials should be typed into StalkMoney until a secure integration is implemented.
