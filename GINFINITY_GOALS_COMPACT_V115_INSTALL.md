# StalkMoney v0.11.5 — Goals Compact Redesign

Frontend-only replacement of the Goals page. Reuses the existing authenticated Goals endpoints and PostgreSQL tables. **No migrations, backend changes or bank transfers.** Does not replace G Split, Budgets, Accounts, Investments, Subscriptions, G AI, or the global stylesheet.

## Files
- `web/app/goals/page.tsx` — real goal, contribution, withdrawal, and activity behavior
- `web/app/goals/goals.module.css` — locally scoped compact styling
- `scripts/apply_goals_shell_v115.py` — optional guarded AppShell tidying: removes global Search Transactions bar and hides duplicate Goals title if AppShell shape is recognized; creates `.before-goals-v115.bak` (not for Git)
- `scripts/test_goals_ui_v115.py` — offline structural tests

## What changed
- Single bold Goals heading and New Goal button
- Active / Total Saved / Remaining / Completed summary cards
- Responsive progress cards for multiple goals, deadlines, progress percentages and suggested monthly saving
- Add Contribution popup for **manual** deposits and withdrawals; backend continues validating that withdrawals never exceed recorded savings
- Manage popup with Edit, Record, Delete (delete requires confirmation)
- Real dated activity feed, either all goals or filtered to selected goal, with View all
- Goals Guide clarifies contributions are *planning records*, not real movement of funds

## Install

Run in WSL Bash at `~/projects/ginfinity`, NOT PowerShell. Download the ZIP to Windows Downloads.

```bash
cd ~/projects/ginfinity
source .venv/bin/activate
set -e
mkdir -p ~/ginfinity-backups
BACKUP="$HOME/ginfinity-backups/goals-before-v115-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$BACKUP"
cp web/app/goals/page.tsx "$BACKUP/"
cp web/components/app-shell.tsx "$BACKUP/"
cp web/app/planning.module.css "$BACKUP/"  # not modified, reference only
unzip -o /mnt/c/Users/sayed/Downloads/ginfinity-goals-compact-v115.zip -d .
python scripts/test_goals_ui_v115.py
python scripts/apply_goals_shell_v115.py
(cd web && npx tsc --noEmit)
git diff --check
```

**No `alembic upgrade` required by this patch.** If you still have pending migrations from older releases, check `alembic current` and `alembic heads` separately before testing features that depend on them.

If the last `git diff --check` flags pre-existing whitespace in an unrelated file, the v0.11.5 UI may still be fine; inspect those lines without blindly modifying other files.

## Run

Backend (if not already running):
```bash
cd ~/projects/ginfinity && source .venv/bin/activate
uvicorn backend.postgres_app:app --reload --host 127.0.0.1 --port 8002
```
Frontend (another terminal, if not already running):
```bash
cd ~/projects/ginfinity/web && npm run dev
```
Visit `http://localhost:3000/goals` and create a temporary test goal; record a manual contribution, verify activity, edit the goal and test a withdrawal. Keep the database backup process you already use if testing with valuable records.

## Notes
- The new Goals module does not link savings goals to a particular bank account because current Goals backend has no authenticated, reconciled account-based savings tracking. Account-linked goal tracking can come in a later release.
- `apply_goals_shell_v115.py` edits AppShell only when a recognized pattern matches. If a newer/custom AppShell differs, it leaves it alone to avoid clobbering other changes.
- Do not stage `*.zip`, `*.bak`, `.env`, `node_modules`, or the unexpected `web/npm` file when committing later.
