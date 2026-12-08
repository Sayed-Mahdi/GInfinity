# StalkMoney v0.10.0 — Budgets + Goals + Investments

This update extends the **existing** `/budgets`, `/goals` and `/investments` sidebar pages. It does not replace the StalkMoney theme, G Suite tools, Dashboard, G AI, or Voice Mode.

## Included features

- **Budgets:** create, edit, delete monthly category budgets; see posted expense totals by category (case-insensitive category matching), usage bars, overspending warnings at >=80%, and spending outside configured budgets. Calculations read *posted `transactions` expenses only*; neither G Split expenses, reimbursements, nor receipt uploads count a second time.
- **Goals:** named savings targets, optional deadline, deposits and withdrawals, progress, dated activity, and approximate monthly contributions required to reach a deadline. These are **manual planning entries**, not cash transfers or bank balances.
- **Investments:** create manual assets (stocks, ETFs, crypto, funds, other), record dated buys/sells and fees, undo the last trade, estimate holdings via a moving-average cost basis, realized and unrealized gains/losses, mark assets with **user-entered price snapshots**, and view portfolio valuation allocation bars. This app **does not connect to brokerages, place trades, fetch quotes, or claim live prices**. A single last-entered price is not a historical performance chart. Valuation excludes unpriced holdings. All values USD.
- Each record belongs to the authenticated StalkMoney user. All writes require the app's existing Clerk session and write-intent header.
- New persistent tables; existing transaction/account/receipt/split/Vault/reimbursement tables are unchanged. The new endpoint prefix is `/api/planning`.

## 1. Protect the working version

Your latest known checkpoint was `ginfinity-g-reimbursements-v095-20261020` (`1b57920`). Before applying the update:

```bash
cd ~/projects/ginfinity
git log -1 --oneline
git status --short
alembic current
```

The database should be at revision `20261021_0012`.

Make a **new database backup** (do not assume Git is a database backup):

```bash
cd ~/projects/ginfinity
mkdir -p ~/ginfinity-backups
umask 077
set -o pipefail
BACKUP="$HOME/ginfinity-backups/before-v100-$(date +%Y%m%d-%H%M%S).dump"
docker compose up -d postgres
docker compose exec -T postgres sh -c 'exec pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$BACKUP" && \
  docker compose exec -T postgres pg_restore -l < "$BACKUP" > /dev/null && \
  echo 'DATABASE BACKUP VERIFIED' && ls -lh "$BACKUP"
```

## 2. Install

Download `ginfinity-budgets-goals-investments-v100.zip` to Windows Downloads. In WSL:

```bash
cd ~/projects/ginfinity
ZIP=$(find /mnt/c/Users/sayed/Downloads -maxdepth 1 -type f \
  -iname 'ginfinity-budgets-goals-investments-v100*.zip' -print -quit)
if [ -n "$ZIP" ]; then
  unzip -o "$ZIP" -d . && echo 'STALKMONEY V0.10.0 FILES INSTALLED'
else
  echo 'ZIP NOT FOUND — download the ZIP first'
fi
```

The archive uses the proper `backend/migrations/versions/` directory (not `alembic/versions/`).

## 3. Check and apply migration

```bash
cd ~/projects/ginfinity
source .venv/bin/activate
alembic heads       # expected: 20261021_0013 (head)
alembic current     # expected BEFORE upgrade: 20261021_0012
```

Once backup and revision are verified:

```bash
alembic upgrade head
alembic current     # expected: 20261021_0013 (head)
```

## 4. Test

```bash
cd ~/projects/ginfinity
source .venv/bin/activate
python scripts/test_financial_suite_v100.py
python scripts/test_planning_migration_v100.py
cd web
npx tsc --noEmit
```

The Python test scripts use temporary **in-memory SQLite**; they do not modify your PostgreSQL records. The migration test runs create-and-drop in its own isolated in-memory database. Verify the frontend on your machine; the packaging environment could validate TSX syntax but **not** run a complete Next.js type-check because the npm registry was unavailable.

If the app is already running, do not start duplicate servers. Otherwise start backend and frontend separately:

```bash
# Terminal A
cd ~/projects/ginfinity && source .venv/bin/activate
uvicorn backend.postgres_app:app --reload --host 127.0.0.1 --port 8002

# Terminal B
cd ~/projects/ginfinity/web
npm run dev
```

Open `http://127.0.0.1:3000/budgets`, `/goals`, and `/investments`. Press Ctrl+Shift+R to refresh. Recommended smoke tests:

1. Budget: create a Groceries budget for the current month, confirm that **posted transactions** affect usage, edit it, delete it.
2. Goal: set a $1,000 target; deposit $400, withdraw $50, confirm $350 saved; changing a goal does not change bank balances.
3. Investments: add a sample asset, buy 2 shares at $100, set a $120 manual price, inspect value ($240), then sell 1 and verify gains. These are recorded examples only and place no real trades.

## 5. Save after validation

Do **not** tag this release until the Python tests, `npx tsc --noEmit`, and browser tests succeed. After confirmation, use `git status --short` and stage only the files in this package. Do not commit `.env` secrets, backups, source archives, or model files.

## Limits and safety

- **Local development prototype**. Do not expose the unreviewed localhost application or financial records to the internet.
- No live brokerage, security quote feed, bank reconciliation, automatic trading, real portfolio history, or scheduled alerts. Manually entered prices have explicit dates; the portfolio value is a snapshot estimate only.
- Goal movements are not linked to financial accounts and do not prove money was transferred.
- For actual financial balances, rely on reconciled accounts/transactions; the planning tools deliberately do not write those records.
- `alembic downgrade` would remove the newly created planning tables and their data; avoid downgrading unless you intentionally want to delete these records and have a restorable backup.
