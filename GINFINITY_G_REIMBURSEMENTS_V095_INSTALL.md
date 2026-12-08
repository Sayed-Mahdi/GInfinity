# StalkMoney v0.9.5 — G Reimbursements

**Base:** v0.9.4 (`ginfinity-receipt-vault-v094-20261020`, commit `e726e21`)

## What's included

Reimbursements now opens through **G Suite → Reimbursements** (no duplicate sidebar entry). Compact silver-and-black interface, searchable claims, four summary cards, private activity timeline, outgoing and incoming reimbursements, draft/submitted/approved/denied/cancelled workflow, exact-decimal partial/full repayments, and an undo function. Claims can link to an owned Smart Receipt, an owned Vault document, or an expense in a G Split group the user can access. You can upload a supporting image/PDF (max 5 MB) to **your private Receipt Vault** from the reimbursement form and attach it to the claim.

**What this does NOT do:** transfer money; automatically mark claims approved; send messages or invite other people; modify bank transactions, cash balances, or G Split settlement balances. Claims are private to their owner, even when linked to an accessible G Split expense. Repayment entries here are tracking records, not actual bank transactions. No email or notifications in this release.

## Safety first: save a database backup

Your v0.9.4 Git checkpoint protects application source, not database changes. In VS Code WSL:

```bash
cd ~/projects/ginfinity
mkdir -p ~/ginfinity-backups
umask 077
set -o pipefail
BACKUP="$HOME/ginfinity-backups/g-reimbursements-before-v095-$(date +%Y%m%d-%H%M%S).dump"
docker compose exec -T postgres sh -c 'exec pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$BACKUP" && \
  docker compose exec -T postgres pg_restore -l < "$BACKUP" > /dev/null && \
  echo 'DATABASE BACKUP VERIFIED' && ls -lh "$BACKUP"
```

If verification fails, do not run the migration. Check `docker compose ps` and PostgreSQL status.

## Install the ZIP

Download `ginfinity-g-reimbursements-v095.zip` into Windows Downloads. From WSL:

```bash
cd ~/projects/ginfinity
ZIP=$(find /mnt/c/Users/sayed/Downloads -maxdepth 1 -type f \
  -iname 'ginfinity-g-reimbursements-v095*.zip' -print -quit)
if [ -z "$ZIP" ]; then
  echo 'ZIP NOT FOUND — download the ZIP first'
else
  unzip -o "$ZIP" -d . && echo 'G REIMBURSEMENTS V0.9.5 INSTALLED'
fi
```

This replaces only necessary application files and adds new files. It **does not modify existing receipt records or remove G Split**.

## Activate the database migration

```bash
cd ~/projects/ginfinity
source .venv/bin/activate
alembic heads       # must show: 20261021_0012 (head)
alembic current     # should show: 20261021_0011
alembic upgrade head
alembic current     # must show: 20261021_0012 (head)
```

Do not run upgrade if `heads`/`current` differ from the expected chain. The migration adds three new tables only: `reimbursement_claims`, `reimbursement_payments`, and `reimbursement_activity`.

## Test

```bash
cd ~/projects/ginfinity
source .venv/bin/activate
python scripts/test_reimbursements_v095.py
cd web
npx tsc --noEmit
```

The Python test uses an isolated in-memory SQLite DB and never accesses your personal PostgreSQL database. The TypeScript check uses your full Next.js project.

If the app is already running, don't start duplicate servers. Otherwise start backend in one terminal:

```bash
cd ~/projects/ginfinity && source .venv/bin/activate
uvicorn backend.postgres_app:app --reload --host 127.0.0.1 --port 8002
```

And frontend in a second terminal:

```bash
cd ~/projects/ginfinity/web && npm run dev
```

Open **http://127.0.0.1:3000/g-suite** → **Reimbursements → Open tool**, refresh with Ctrl+Shift+R.

### Suggested smoke test

1. Create an incoming $120 claim for a friend/employer.
2. Link a saved receipt or upload supporting proof to Vault from the form (private to you).
3. Record a $40.25 repayment; remaining should be $79.75.
4. Record $79.75; status should be Paid in full.
5. Undo a repayment and edit the claim; confirm Activity updates.
6. Visit Dashboard and G Split; no new ledger transaction or G Split settlement should have been created.
7. If another account exists, confirm they cannot see your private claims or evidence.

### Restore points

- Current v0.9.4 Git tag: `ginfinity-receipt-vault-v094-20261020`
- Database backup made immediately before installing (see path printed above).
- Save v0.9.5 with a *new* commit/tag **only after** successful live testing.

Don't run a database downgrade on real data without planning a restore, because downgrades remove the new reimbursement tables and records.

### Limits

The claims list is capped at 300 most recently updated entries for this local release. The displayed totals cover those entries; paging will be added later if needed. Split links are references rather than automatic reimbursements, preventing silent double accounting. This release does not connect to other users' reimbursements or send automatic payment requests.
