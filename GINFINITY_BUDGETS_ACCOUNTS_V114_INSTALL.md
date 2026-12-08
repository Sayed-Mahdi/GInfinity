# StalkMoney Budgets v0.11.4 — Spending Accounts

## What changes

- Compact Spending Accounts chips, Add Account and Manage dialogs replace the large Bank Connect banner.
- Add Account: include an existing StalkMoney account, create a real manual checking/savings/cash account, or see the honest bank-linking status.
- Manage: include all or choose specific accounts, include/exclude unassigned transactions, and set 70/80/90% warning level.
- Account selection and warning settings are saved **per authenticated user in PostgreSQL** and used by the **backend** to recalculate monthly budget totals. The default (`all`) keeps existing totals unchanged, including unassigned transactions, until preferences are changed.
- Existing category budgets and financial ledger are not rewritten. The summary label is now **Monthly Budget** rather than Total Allocated.
- **No live bank integration**, no simulated linked accounts, no subscription/transaction/split/G AI changes.
- Current Accounts API only allows checking, savings, and cash manual accounts. Credit-card account creation is **not included** in this release; adding it requires a separately reviewed ledger model change.

## Files in this ZIP

```
web/app/budgets/page.tsx
web/app/budgets/budgets.module.css
web/lib/budget-accounts-api.ts
backend/migrations/versions/20261022_0017_budget_account_preferences.py
scripts/apply_budgets_backend_v114.py
scripts/test_budget_accounts_v114.py
scripts/test_budgets_ui_v114.py
scripts/test_budgets_migration_v114.py
GINFINITY_BUDGETS_ACCOUNTS_V114_INSTALL.md
```

The backend installer **edits only** `backend/planning_api.py` and `backend/planning_models.py` with strict code-pattern checks and automatically saves copies of those files under `~/ginfinity-backups`. It is idempotent on complete installations. No main API client or AppShell files are replaced.

## Before installation — confirm previous v0.11.3 and migration 0016

```bash
cd ~/projects/ginfinity
source .venv/bin/activate
alembic current
alembic heads
```

Before installing, `alembic current` should show `20261022_0016`, and `alembic heads` should also show `20261022_0016` (assuming no later migrations were added). **If your database or code is newer, stop and reconcile revisions before proceeding.**

## Back up first

```bash
cd ~/projects/ginfinity
source .venv/bin/activate
set -e
umask 077
mkdir -p ~/ginfinity-backups
BACKUP="$HOME/ginfinity-backups/before-budgets-v114-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$BACKUP"
tar -czf "$BACKUP/code.tar.gz" backend/planning_api.py backend/planning_models.py web/app/budgets/page.tsx web/app/budgets/budgets.module.css
docker compose exec -T postgres sh -c 'exec pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$BACKUP/database.dump"
docker compose exec -T postgres pg_restore -l < "$BACKUP/database.dump" > /dev/null
ls -lh "$BACKUP"
```

## Install (after backup)

Download `ginfinity-budgets-accounts-v114.zip` to Windows Downloads. Then:

```bash
cd ~/projects/ginfinity
source .venv/bin/activate
set -e
unzip -o /mnt/c/Users/sayed/Downloads/ginfinity-budgets-accounts-v114.zip -d .
python scripts/apply_budgets_backend_v114.py
python scripts/test_budgets_migration_v114.py
python scripts/test_budget_accounts_v114.py
python scripts/test_budgets_ui_v114.py
alembic heads
alembic current
```

Expected new Alembic head: `20261022_0017 (head)` and current database revision BEFORE upgrade: `20261022_0016`.

## Activate schema, verify, and open

```bash
cd ~/projects/ginfinity
source .venv/bin/activate
set -e
alembic upgrade head
alembic current
cd web
npx tsc --noEmit
```

The database should now show `20261022_0017 (head)`. Start/refresh the existing FastAPI backend on port 8002 (its `--reload` process usually detects backend edits) and the Next.js dev server on port 3000 if they are not already running. Open http://localhost:3000/budgets and test:

1. Add Budget popup; no category budget data lost.
2. Add Account -> Add Manually -> create a checking/savings/cash account. It should also appear on the Accounts page.
3. Add Account -> Select Existing Account -> include an excluded account.
4. Manage -> select only one account (uncheck unassigned) -> save. Summary/category totals should now reflect only that account's recorded expense transactions.
5. Manage -> include all accounts -> restore original all-source totals.
6. Connect a Bank -> message says real bank connectivity is NOT active.
7. Switch month, refresh, edit or delete a test budget, verify amounts and transactions intact.

## Important safeguards

- Imported transactions without account assignments are controlled by the `Include unassigned transactions` option. Under the default All mode, they stay included to preserve existing calculations.
- Account selection is private server-side, not localStorage, and is enforced for every budget view.
- This build has **no bank connection flow**, no actual push notification delivery, and no credit-card account creation.
- The migration adds `planning_budget_preferences` and does not modify existing finance rows.
- No ZIP can automatically test your actual Next.js dev environment. The full TypeScript and browser checks must run locally.

## Test coverage in package

- `scripts/test_budget_accounts_v114.py`: isolated account scope, user-ownership validation, unassigned transactions, warning limits, default-compatibility and ledger protection.
- `scripts/test_budgets_migration_v114.py`: isolated SQLite upgrade/downgrade.
- `scripts/test_budgets_ui_v114.py`: page structure, styles, new client, and backend registration.
