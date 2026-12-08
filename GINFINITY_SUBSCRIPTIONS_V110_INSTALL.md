# StalkMoney v0.11.0 — Subscriptions redesign

## Scope
- Compact subscription table and summary cards.
- Manual subscription create/edit/delete (owned by current user); does not create ledger transactions.
- Existing detected transaction subscription decisions preserved (confirm/ignore/reset).
- `Connect bank` opens an informative dialog: **real bank linking is not yet implemented**. Existing import route remains available.
- New table `manual_subscriptions` in Alembic revision `20261022_0015` following `20261021_0014`.
- Existing `backend/postgres_app.py`, `backend/migrations/env.py`, and other features are not replaced: run the integration script once after extraction.

## Before installing
Confirm your DB is at `20261021_0014 (head)` using `alembic current`. Your existing previous Git checkpoint and database backups should remain intact. This ZIP assumes v0.10.9 or later.

## Install (from ~/projects/ginfinity)
```
mkdir -p ~/ginfinity-backups
umask 077
set -o pipefail
BACKUP="$HOME/ginfinity-backups/before-subscriptions-v110-$(date +%Y%m%d-%H%M%S).dump"
docker compose exec -T postgres sh -c 'exec pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$BACKUP"
docker compose exec -T postgres pg_restore -l < "$BACKUP" > /dev/null

echo "BACKUP VERIFIED: $BACKUP"
# Download ZIP into Windows Downloads, then:
unzip -o '/mnt/c/Users/sayed/Downloads/ginfinity-subscriptions-v110.zip' -d .
python scripts/apply_subscription_integration_v110.py
alembic heads
alembic upgrade head
alembic current
python scripts/test_subscriptions_v110.py
cd web && npx tsc --noEmit
```
Verify `20261022_0015 (head)`; restart the FastAPI server if it is not running with `--reload`. Test manually adding, editing, deleting, and filtering a fictional subscription. Inspect existing transaction-detected subscriptions too.

## Important limitations
- `Connect bank` is a nonfunctional informational button; Plaid or another properly secured aggregator must be integrated and approved before using real bank data.
- Estimates may count the same provider twice if also added manually. This is explained in the help popup.
- This release adds no bank charges, real trades, payouts, or auto debits.
- Automated file tests are structural only; production authentication/security review and browser runtime checks remain necessary.
