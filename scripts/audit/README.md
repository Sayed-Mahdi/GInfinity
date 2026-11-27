# Security & data-integrity audit scripts

Live tests that need **PostgreSQL** (row locks, `ON CONFLICT`, real concurrency) and so can't run in
the in-memory pytest suite. Findings are written up in
`docs/audit/SECURITY_DATA_INTEGRITY_AUDIT_2026-11.md`; the reproducible pytest checks are in
`tests/test_audit_2026_11.py`.

> **Never point these at real data.** Use a throwaway PostgreSQL database. `audit_server.py` accepts
> any `user_<name>` bearer token as a login, so it refuses to start unless `GINFINITY_AUDIT_SERVER=1`
> is set **and** every user in the database has an `@example.test` email.

## Setup (throwaway database)

`backend/database.py` connects to `ginfinity_v2_dev` on `127.0.0.1:5432` as `ginfinity`. Run a
separate, disposable PostgreSQL instance on that port (not your real one), create the database,
and migrate it:

```bash
alembic upgrade head
```

Start the test-only server from this folder:

```bash
GINFINITY_AUDIT_SERVER=1 POSTGRES_PASSWORD=<throwaway password> uvicorn audit_server:app --port 8003
```

## Run

| Script | What it checks | Last result |
|---|---|---|
| `isolation_sweep.py` | User B attacks every ID-based endpoint with user A's IDs, references A's records from B's own requests, plus no-login requests; full-database fingerprint before/after | 147/147 |
| `role_matrix.py` | Every admin/developer/staff endpoint × owner, env admin/developer, DB-granted admin/developer/support/analyst, customer, anonymous; escalation, suspension and audit-log checks | 189/189 |
| `integrity.py` | Simultaneous requests (double-spend, duplicates), edit/delete consequences, balances recomputed in SQL | 12/14 (INT-01, INT-03; INT-02 is intermittent) |
| `privacy_pg.py` | Data export and account deletion on PostgreSQL: nothing left referencing the user, shared groups kept with identical balances, unshared groups removed | 8/8 |

```bash
AUDIT_DB_DSN="host=127.0.0.1 dbname=ginfinity_v2_dev user=ginfinity password=<pw>" python isolation_sweep.py
```

Run each script against a **fresh** database (they create fixed test users and names). Results are
also written to `*_result.json` (git-ignored).

## Browser flows (`e2e/`)

Playwright scripts that drive the real UI. They need a test build of `web/` in which `@clerk/nextjs`
is replaced by `e2e/clerk-stub.tsx` (always signed in as `user_e2e`); `e2e/next.config.audit.ts`
does this with a webpack alias. Copy `web/` elsewhere, put both files in it (rename the config to
`next.config.ts`), `npx next build && npx next start --port 3001`, then:

```bash
node e2e/smoke.js <out-dir>
```

```bash
node e2e/flow_accounts.js <screenshots-dir>
```

Also available: `flow_planning.js`, `flow_gsuite.js` (needs `statement.csv` and `warranty.pdf` next to
it), `flow_archive.js` and `flow_privacy.js` (Settings export + account deletion; run it **last**, it
deletes the test user). Run `flow_accounts.js` first on a fresh database.

`flow_bank_ledger.js` checks linked-bank transactions in the UI (count in totals, refunds, transfers,
pending, re-categorize, hide, Overview, Subscriptions). It needs a test bank connection for `user_e2e`
seeded with the same transactions as `tests/test_bank_ledger.py`, with "Count in totals" off.
