# StalkMoney — Security & Data-Integrity Audit (November 2026)

**Scope:** backend authorization for every API route; admin, developer and staff permissions;
financial data integrity (concurrency, edit/delete consequences, database relationships);
secrets and hardening; admin capabilities needed to operate in production.
**Excluded:** G AI and the voice assistant (by request). The full UI feature matrix and mobile
layouts were out of scope for this round.
**Code audited:** `v2-midnight-blue` at `f8c95f3`, on branch `audit/security-data-integrity`.
**Status:** findings only. No fixes have been made; each needs approval first.

## Remediation status (updated 2026-11-27, branch `fix/launch-blockers`)

All **"before any public user"** items are fixed, tested on PostgreSQL and in the browser:

| ID | Status | Fix | Evidence |
|---|---|---|---|
| ADM-01 | ✅ Fixed | Settings › Your data › Delete account; `DELETE /api/me` (typed phrase + email, staff refused) | `tests/test_account_privacy.py`, `scripts/audit/privacy_pg.py` 8/8, `e2e/flow_privacy.js` 10/10 |
| ADM-02 | ✅ Fixed | Settings › Download my data; `GET /api/me/export` (ZIP, no secrets) | same |
| INT-06 | ✅ Fixed | Migration 0023 (`split_groups.user_id` RESTRICT); deletion transfers shared groups, anonymizes the member | same; no row left referencing a deleted user |
| SEC-01 | ✅ Fixed | Per-IP, per-user, heavy-endpoint and staff-write limits (`backend/request_guards.py`) | `tests/test_request_guards.py` |
| SEC-03 | ✅ Fixed | 413 above `GINFINITY_MAX_REQUEST_BYTES` (12 MB), with or without Content-Length | `tests/test_request_guards.py` |
| SEC-06 | ✅ Fixed | `backend/settings.py`; `GINFINITY_ENV=production` refuses to start with unsafe settings | `tests/test_audit_2026_11.py`; restored-DB run via `DATABASE_URL` |
| SEC-05 | ✅ Fixed | `/docs`, `/redoc`, `/openapi.json` off in production | `tests/test_audit_2026_11.py` |
| ADM-03 | ✅ Fixed | Grouped, scrubbed error capture; console › Errors; optional alert webhook | `tests/test_error_tracking.py`; caught a real PostgreSQL bug during testing |
| SEC-02 | ✅ Fixed | Anti-framing, nosniff, referrer, permissions headers; HSTS + report-only CSP in production | verified with `curl -I` on a production build; 48/48 browser checks |
| SEC-04 | ✅ Fixed | next 15.5.29 + postcss 8.5.33 override | `npm audit`: 0 vulnerabilities |
| ADM-07 | ✅ Fixed | `docs/operations/BACKUP_AND_RESTORE.md`, `scripts/ops/restore_drill.py` | drill PASS (43 tables identical; app served identical balances) |

Still open (post-launch roadmap): INT-01, INT-03, SPL-01, SEC-10, ADM-04, ADM-06, SEC-11, and the
Low items. Deployment steps: `docs/operations/DEPLOYMENT.md`.

## Summary

| Area | Result |
|---|---|
| Cross-user isolation (live PostgreSQL) | ✅ **143/143.** No user could read, change, delete or reference another user's data |
| Admin/staff permissions (live PostgreSQL) | ✅ **180/180.** Every endpoint × 8 personas matches the intended rules; escalation blocked; audit log written |
| Money arithmetic & balances | ✅ All money stored as exact `NUMERIC`; API balances equal a SQL recomputation |
| Double-spend under concurrency | ✅ Goals, investments, reimbursements, Split repayments, budgets, imports, receipts all safe |
| Sign-in token verification | ✅ RS256, issuer, expiry and origin checked; forged and expired tokens already tested |
| Committed secrets / vulnerable Python packages | ✅ None found |
| Open findings | **23**: 0 critical · 6 high · 11 medium · 6 low |

**The security core is sound.** The open findings are mostly **things a public service needs that a
local prototype didn't**: rate limiting, account deletion and export, error tracking, configuration
for real domains, security headers and backups. There are also three data-integrity gaps and one
product decision for Split.

## Findings

Severity: **High** = must fix before public launch · **Medium** = fix soon after, or before
launch if cheap · **Low** = hardening and polish.
Result: **Fail** = exists but wrong · **Missing** = capability absent · **Decision** = product
choice needed.

| ID | Sev. | Result | Module | Finding |
|---|---|---|---|---|
| ADM-01 | High | Missing | Account / privacy | Customers cannot delete their account and data |
| ADM-02 | High | Missing | Account / privacy | Customers cannot export their data |
| INT-06 | High | Fail | Database / Split | Deleting a user would cascade-delete shared Split groups owned by them, erasing other members' history; no safe deletion path exists |
| SEC-01 | High | Missing | API (all) | No rate limiting on any endpoint (voice only) |
| SEC-06 | High | Fail | Deployment config | Hosts, origins and database location are hard-coded to localhost |
| ADM-03 | High | Missing | Operations | No error tracking or alerting; failures are invisible to staff |
| SEC-02 | Medium | Missing | Web app | No security headers (CSP, anti-framing, HSTS, Referrer-Policy) |
| SEC-03 | Medium | Missing | API (uploads) | No request-body size cap before upload handlers read the file |
| SEC-04 | Medium | Fail | Web dependencies | Next.js 15.5.28 has 3 moderate advisories; PostCSS has a high one |
| SEC-10 | Medium | Missing | Admin console | Staff *viewing* a customer's details isn't audit-logged (only changes are) |
| INT-01 | Medium | Fail | Transactions (and other creates) | No idempotency: a retried or double-submitted create is stored twice |
| INT-03 | Medium | Fail | Transactions × Receipts | Editing a transaction leaves its linked receipt's total stale, without warning |
| SPL-01 | Medium | Decision | Split Bills | Any member can edit others' expenses, undo others' repayments and record repayments between other people |
| ADM-04 | Medium | Missing | Support | Customers have no way to contact support; cases are staff-created only |
| ADM-06 | Medium | Missing | Audit log | No search, filter or export; no retention policy; not append-only |
| ADM-07 | Medium | Missing | Operations | No documented or tested backup-and-restore procedure |
| SEC-11 | Medium | Decision | Auth (web) | Clerk route protection is switched off; staff MFA isn't enforced by the app |
| INT-02 | Low | Fail | Accounts × Transactions | Deleting an account while a transaction is added to it can return a 500 (intermittent; no corruption) |
| INT-04 | Low | Decision | Imports | Deleting an imported transaction also deletes its import marker, so re-uploading the statement brings it back |
| SEC-05 | Low | Fail | API | Interactive API docs (`/docs`, `/openapi.json`) are public |
| SEC-07 | Low | Fail | Logging | Access logs record amounts and search terms sent in URLs |
| SEC-08 | Low | Fail | Auth | Email and name are copied from Clerk at first sign-in and never refreshed |
| SEC-09 | Low | Fail | Classic admin pages | `/admin/classic` and `/developer/classic` refuse the owner and database-granted staff |

## Finding details

Each entry lists: expected vs actual · affected files · recommended fix · evidence or reproduction.
Tests marked **[xfail]** are in `tests/test_audit_2026_11.py` and fail today on purpose. They will
flag as soon as the defect is fixed.

### High

**ADM-01: No self-service account deletion** [xfail `test_customer_can_request_account_deletion`]
- *Expected:* a signed-in customer can delete their account; personal data is erased or anonymized
  within a stated time, as GDPR and CCPA require.
- *Actual:* no endpoint or screen. Staff can only suspend.
- *Files:* `backend/` (new endpoint), `web/app/settings/page.tsx`, migrations.
- *Fix:* a deletion request with typed confirmation and re-authentication, then a purge job. Order
  of the purge and handling of shared data depend on INT-06. Keep audit records anonymized, not
  deleted.

**ADM-02: No data export** [xfail `test_customer_can_export_their_data`]
- *Expected:* a customer can download all their data (machine-readable).
- *Actual:* none. The only export is the CSV in the old Drive prototype, which isn't mounted.
- *Fix:* `GET /api/me/export` returning a ZIP of JSON/CSV per module plus original receipt and
  document files. Rate-limit it and audit-log it.

**INT-06: User deletion would erase other people's shared data** [xfail `test_deleting_a_group_owner_does_not_erase_a_shared_group`]
- *Expected:* when a customer leaves, groups they share with others keep their expenses,
  repayments and chat. The leaving member is anonymized.
- *Actual:* `split_groups.user_id → users ON DELETE CASCADE`. Deleting the owner deletes the
  group and everything in it (expenses, shares, settlements, chat, invites) for **all** members.
  Meanwhile `transactions`, `accounts`, `account_transfers`, `import_receipts` and
  `split_chat_messages` are `RESTRICT`, so a simple delete fails anyway. There is no consistent
  deletion design.
- *Files:* `backend/split_models.py` and migration `20261020_0008_g_split.py` (FK), plus the FK
  map below.
- *Fix:* change `split_groups.user_id` to `RESTRICT` (or nullable with ownership transfer). Define a
  purge order that deletes personal records, transfers or anonymizes shared ones, and keeps the
  audit trail.
- *Evidence:* FK map in "Database relationships" below; pytest reproduction above.

**SEC-01: No rate limiting**
- *Expected:* per-user and per-IP limits on all API calls, stricter on expensive or sensitive ones
  (uploads, imports, receipt scanning, email reveal, staff actions).
- *Actual:* only the voice endpoint limits requests (`g_realtime_voice.py:_rate_limit`). Login is
  rate-limited by Clerk itself.
- *Files:* `backend/postgres_app.py` (middleware), the reverse-proxy configuration.
- *Fix:* limits at the reverse proxy or CDN, plus an app-level limiter keyed by user ID for heavy
  endpoints (shared store, e.g. Redis, when running more than one worker).

**SEC-06: Localhost-only configuration**
- *Actual:*
  - `backend/database.py` hard-codes `127.0.0.1:5432/ginfinity_v2_dev`;
  - `web/next.config.ts` proxies to `127.0.0.1:8003`;
  - `CLERK_ALLOWED_ORIGINS` defaults to localhost;
  - the Plaid redirect allowlist only accepts `localhost:3001`.
- *Fix:* read the database URL, API origin, allowed origins and Plaid redirect from environment
  variables, and fail at startup if production values are missing.

**ADM-03: No error tracking**
- *Expected:* unhandled exceptions are captured with context and alert someone.
- *Actual:* the developer console shows request counts and 4xx/5xx totals by route
  (`control_http_metrics`), but no error details, stack traces or alerts.
- *Fix:* an error-tracking service (backend and web) with alerting; link it from the developer
  console. Scrub financial fields before sending.

### Medium

**SEC-02: No security headers.** `web/next.config.ts` sets no `headers()`. Add CSP (start in
report-only mode), `frame-ancestors 'none'`, HSTS (at the proxy), `Referrer-Policy:
strict-origin-when-cross-origin`, `X-Content-Type-Options: nosniff` and `Permissions-Policy`. This
doesn't change how the UI looks.

**SEC-03: No request-size cap.** Upload handlers cap what they read (receipts and vault 5 MB,
CSV 2 MB, PDF 8 MB), but the framework accepts the whole upload first. Add a proxy body limit
(about 10 MB) and a middleware that rejects a larger `Content-Length` with 413.

**SEC-04: Frontend advisories.** `npm audit --omit=dev`: `next@15.5.28` has GHSA-7qx7-33qx-rqx2,
GHSA-f3mh-rxg3-f5g2 and GHSA-pc58-hwjq-p385 (moderate); `postcss` has GHSA-qx2v-qp2m-jg93 and
others (high, mostly build-time). Upgrade to the latest patched 15.x and rebuild. Python:
`pip-audit` found none.

**SEC-10: Staff read access isn't audited.** `GET /api/control/ops/users/{uid}` and the user and
overview lists are not logged; changes and email reveals are (verified). For a finance app, log
who viewed which customer and when (action `user.view`).

**INT-01: Duplicate creates on retry or double-submit** [xfail `test_retried_create_with_the_same_idempotency_key_is_stored_once`]
- *Reproduction:* send the same `POST /api/transactions` twice at once and you get two rows
  (`scripts/audit/integrity.py`, check 8).
- *Mitigation today:* the UI disables the Save button while saving.
- *Fix:* accept an `Idempotency-Key` header on create endpoints (transactions, transfers, goal
  entries, trades, payments, settlements). Store key → response for 24 hours, and have the web app
  send a key per form submission.

**INT-03: Transaction edits don't consider linked receipts** [xfail `test_editing_a_receipt_linked_transaction_amount_is_blocked_or_flagged`]
- *Reproduction:* link a $20 receipt to a $20 expense, then edit the expense to $200. The response
  is 200; the receipt still says $20, and nothing warns the user.
- *Files:* `backend/postgres_app.py:update_transaction`, `web/app/transactions/page.tsx`.
- *Fix:* when a receipt is linked, either block amount and kind changes (409 with a clear message),
  or require confirmation and unlink. Show "receipt attached" on the row.

**SPL-01: Member permissions in shared groups (decision needed)** [xfail `test_member_cannot_undo_someone_elses_repayment`]
- *Observed with a joined member:*
  - edits the owner's expense: 200;
  - undoes the owner's repayment: 200;
  - records Dave→Alice: 201;
  - adds an expense "paid by Dave": 201.
- *Correctly blocked:* deleting the group, renaming it, inviting people, and removing members
  (403). Deleting an expense once repayments exist is also blocked (409).
- Every change appears in the group activity log.
- *Options:*
  - **(a)** keep it open, like popular expense-sharing apps, but notify the affected people;
  - **(b)** only the creator, the owner, or the two people involved can undo a repayment;
  - **(c)** only the owner and creator can edit or delete.
- *Recommendation:* (b) for repayments, (a) for expenses.

**ADM-04: No customer support intake.** Support cases can only be created by staff
(`POST /api/control/ops/support`). Add "Contact support" in Settings that creates a case linked to
the customer.

**ADM-06: Audit log limits.** The console pages through events, but there's no filter by actor,
action or date, no export, no retention policy, and nothing stops a database owner from editing
rows. Add filters and CSV export. Revoke `UPDATE`/`DELETE` on `control_audit_events` from the app's
database role, or ship events to append-only storage.

**ADM-07: Backups.** No backup or restore runbook. Use managed PostgreSQL with point-in-time
recovery, and run a restore drill before launch. Receipt and document files live in the database,
so they're covered by the same backups.

**SEC-11: Defence in depth for sign-in (decision).**
- `web/middleware.ts.off` means Next.js doesn't block unauthenticated page loads. Data is still
  protected because every API call is checked server-side (verified above).
- Enabling Clerk middleware adds a second layer.
- Enforce MFA for staff accounts in Clerk.

### Low

- **INT-02:** `create_transaction` or `update_transaction` racing an account delete can raise an
  unhandled `IntegrityError` and return 500 (seen once in 2 runs). Catch it and return 409. The
  database prevented any orphan record.
- **INT-04:** `import_receipts.transaction_id → transactions ON DELETE CASCADE`, so deleting an
  imported row makes it importable again. Decide whether to keep a "deleted" marker so it stays
  skipped.
- **SEC-05:** [xfail `test_api_docs_are_not_public`] Set `docs_url`, `redoc_url` and `openapi_url`
  to `None` outside development.
- **SEC-07:** `GET /api/receipts/matches?amount=…` and `…/search?q=…` put financial values in
  URLs, which end up in proxy and access logs. Strip query strings from logs, or move these to
  POST.
- **SEC-08:** `backend/auth.py` copies the email and display name when the user is first
  provisioned. Refresh them periodically or via Clerk webhooks.
- **SEC-09:** [xfail `test_platform_owner_can_open_the_classic_admin_overview`]
  `control_center_api._require_role` only checks environment lists. Route it through
  `control_ops_api.require`, or retire the classic pages.

## Verified (passing) controls

- **Every API route requires a signed-in user** except `/` and a disabled legacy page (136 routes
  inventoried) [guard test `test_every_api_route_requires_a_signed_in_user`].
- **Cross-user isolation** (`scripts/audit/isolation_sweep.py`, 143 checks):
  - 54 read, change and delete attempts with another user's IDs were all refused;
  - the same 54 with no login were all refused;
  - 24 list and search endpoints showed none of the other user's data;
  - 13 attempts to reference another user's accounts, receipts, documents, Split members or
    transactions from one's own requests were all refused;
  - a full-database fingerprint was unchanged after the attacks.
- **Split owner-only actions:** delete, rename, invite and remove members are blocked for joined
  members.
- **Role matrix** (`scripts/audit/role_matrix.py`, 180 checks), across 20 admin, developer and staff
  endpoints:
  - the owner, environment admin and developer, database-granted admin, developer, support and
    analyst, ordinary customers, and anonymous users each got exactly the access the code
    intends;
  - customers always get 403 and anonymous users 401 [guard test];
  - admins can't grant roles, and the owner can't change their own role;
  - staff and the owner can't be suspended, and staff can't suspend themselves;
  - suspend and restore require the typed word;
  - suspension blocks the customer on their next request, and revoking a role is immediate;
  - an audit row is written for every suspend, restore, role grant or revoke, email reveal, case
    and incident change.
- **Concurrency** (`scripts/audit/integrity.py`): five simultaneous requests let exactly one
  through for:
  - goal withdrawals and investment sells;
  - reimbursement payments and Split repayments;
  - budget creation and receipt saving.

  Importing the same statement five times at once created no duplicates.
- **Balances:** every account balance from the API equals opening + income − expenses ± transfers
  computed in SQL, and all-time net cash flow matches.
- **Money types:** every amount, balance, price, fee and total column is `NUMERIC`.
- **Sign-in:** RS256 signature, issuer, `exp`, `nbf` and `iat` are required, plus the session ID and
  an origin (`azp`) allowlist, and a verified email from Clerk. Tests cover forged, wrong-origin and
  expired tokens (`tests/test_v041.py`).
- **Cross-site requests:** writes need the `X-GInfinity-Intent` header [guard test]. Sign-in uses
  the `Authorization` header, not cookies.
- **Secrets:** none committed (`git grep` for key patterns; `.env*` ignored). Plaid tokens are
  encrypted (Fernet). Emails are masked in staff lists, and revealing one is admin-only and
  audited.
- **Dependencies:** `pip-audit` found no known vulnerabilities.

## Database relationships (deletion consequences)

From `pg_constraint` on a fully migrated database:

- **Cascade (deleting the parent deletes these):**
  - personal planning and documents follow their user (budgets, goals, investment assets,
    manual subscriptions, receipts, vault documents, reimbursement claims, Plaid items);
  - children follow their parent (goal entries, trades, payments, Split shares and members);
  - **`split_groups` follows its owner** ⚠ (INT-06);
  - `import_receipts` follow their transaction and account (INT-04).
- **Set NULL (link removed, record kept):**
  - transactions → account;
  - receipts → transaction;
  - claims → receipt, vault document or Split expense;
  - Split expenses → receipt;
  - staff, audit and Split activity → user.
- **Restrict (delete refused while referenced):**
  - user → transactions, accounts, transfers, imports, chat messages;
  - account → transfers, imports, transactions (composite owner key);
  - Split member → expenses, shares, settlements.
- **Columns without a foreign key** (intentional, history and cursors):
  `split_activity.expense_id`, `split_chat_cursors.last_read_message_id`,
  `split_notification_cursors.cleared_through_activity_id`.

**Safe to delete vs keep:**
- **Hard-delete is fine for** a user's own drafts and planning records, unused accounts, vault
  documents and receipts. Receipts are unlinked, never cascaded into the ledger.
- **Keep with archive or anonymization:**
  - ledger records (transactions, transfers, imports): already archive-first;
  - Split groups shared with others;
  - reimbursement payments (undo is logged);
  - control audit events, support cases and incidents (set NULL on user).

## Prioritized remediation roadmap

1. **Before any public user:**
   - account deletion and export, designed together (ADM-01, ADM-02, INT-06);
   - deployment configuration from environment (SEC-06), rate limiting (SEC-01), error tracking
     (ADM-03);
   - backups and a restore drill (ADM-07);
   - security headers and a body-size cap (SEC-02, SEC-03);
   - dependency upgrade (SEC-04), hide API docs (SEC-05).
2. **First weeks after launch:**
   - idempotency keys (INT-01) and receipt-linked edit guard (INT-03);
   - Split permission decision (SPL-01);
   - staff view auditing (SEC-10) and audit-log tooling (ADM-06);
   - support intake (ADM-04), Clerk middleware and staff MFA (SEC-11).
3. **Hardening:**
   - 500 on the delete race (INT-02), import tombstones (INT-04);
   - URL logging (SEC-07), profile refresh (SEC-08), classic admin pages (SEC-09).

## Test coverage added in this audit

| Suite | Type | Count | Runs where |
|---|---|---|---|
| `tests/test_audit_2026_11.py` | Guard (API/RBAC regression) | 3 pass | `pytest` (SQLite, CI-friendly) |
| `tests/test_audit_2026_11.py` | Defect reproductions, `xfail(strict=True)` | 8 | `pytest` |
| `scripts/audit/isolation_sweep.py` | Cross-user API + DB integration | 143 | Throwaway PostgreSQL + `audit_server.py` |
| `scripts/audit/role_matrix.py` | RBAC matrix + escalation + audit log | 180 | Throwaway PostgreSQL |
| `scripts/audit/integrity.py` | Concurrency and consistency | 14 | Throwaway PostgreSQL |
| `scripts/audit/e2e/*.js` | Browser end-to-end (from the earlier review) | 38 + smoke of 21 pages | Test build with Clerk stub |

Full suite: `pytest` 63 passed + 8 expected failures. `scripts/test_*.py`: 35 passed.

## Could not be tested here

- **Real Clerk sign-in:** sessions expiring in the browser, sign-out and sign-in persistence, MFA.
  There are no Clerk keys or network access here; tokens were checked in unit tests and a stand-in
  was used for the browser.
- **Plaid with real banks or keys, OCR receipt scanning, market quotes:** they need keys, network
  access or local tools.
- **Production infrastructure:** TLS, proxy limits, backups and secret storage, because none exists
  yet.
- **Load and large datasets, network failures during browser flows, mobile layouts:** not in this
  round.
- **G AI and voice:** excluded by request.
- **"Protected local backup":** not present in this environment; nothing outside the repository was
  touched.
