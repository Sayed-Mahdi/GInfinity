# StalkMoney v0.9.1 — G Split (Split Bills)

**Base:** v0.9.0 Intelligent Finance AI, after installing and testing the previous ZIP. This is an **overlay ZIP**, not a complete standalone repository. It preserves your G Voice Mode, AI receipt engine and black/silver layout, and adds a compact sidebar shortcut for Split Bills. G Couples is **not** included.

## New functionality

- **Private groups:** create a group with your own display name and up to 24 others. Add people later.
- **Shared expenses:** enter title, date, amount, and which member paid. Split equally, assign exact dollar shares, or choose percentages. Allocation is validated server-side in cents; percentage rounding distributes residual cents deterministically.
- **Group balances:** track who is net owed or owes money, including your own balance. Each expense has an inspectable member-by-member breakdown.
- **Settle up:** suggests member-to-member repayments from net group balances. Record **Mark paid only if payment really happened**, or undo a recorded repayment. Overpayments are rejected on the backend.
- **Saved Smart Receipts:** select a previously saved receipt when adding a group expense, or click **Split** next to one in the receipt list. An expense linked to a receipt must match that receipt's total; a second use of the same receipt within one group is prevented. If following a Split link with no groups yet, create a group first and then select the receipt in the expense form.
- **Editing/removal:** delete incorrect split expenses when no repayments are recorded. Repayments must be removed first if any exist. Empty groups can be deleted.
- **Separate ledger:** G Split is its own bookkeeping tool. It does **not** create or change a bank transaction, make payments, message/invite participants, or access their StalkMoney accounts.
- **Privacy:** all G Split API operations are scoped to the signed-in user's own groups; receiving/sending money is only a record of payment you mark manually.

## One-time setup (WSL / VS Code)

### A. Protect the currently working v0.9.0

In `~/projects/ginfinity`, check whether you already committed v0.9.0:

```bash
cd ~/projects/ginfinity
git log -1 --oneline
git tag -l ginfinity-v090-20261020
git status --short
```

If there is **no** `ginfinity-v090-20261020` tag, save v0.9.0 first with the exact files previously supplied in the v0.9.0 checkpoint instructions. Do not `git add .`: your project may contain ZIP archives and secrets. If there are unexpected local code changes, stop and review before applying this overlay. Git does **not** back up database records; keep a separate PostgreSQL backup.

### B. Extract v0.9.1

Download `ginfinity-g-split-v091.zip` from ChatGPT to your **Windows Downloads** folder, then run:

```bash
cd ~/projects/ginfinity
ZIP=$(find /mnt/c/Users/sayed/Downloads -maxdepth 1 -type f -iname 'ginfinity-g-split-v091*.zip' -print -quit)
if [ -z "$ZIP" ]; then
  echo 'DOWNLOAD THE G SPLIT ZIP FIRST'
else
  unzip -o "$ZIP" -d .
  echo 'G SPLIT FILES INSTALLED'
fi
```

**10 new/updated application files + this guide** are included. No secrets, database files or dependencies are bundled.

### C. Apply the ONE database migration

> Unlike v0.9.0, v0.9.1 **does require a migration** to store groups and expenses. It only adds new tables, with no modification to your pre-existing tables. Take/verify a PostgreSQL backup before migrating.

```bash
cd ~/projects/ginfinity
source .venv/bin/activate
alembic heads
alembic current
```

Expected new head: `20261020_0008`. Expected previous applied revision: `20261020_0007`. If Alembic reports missing revisions or multiple unexpected heads, **stop and share the output** rather than forcing the upgrade. Otherwise:

```bash
alembic upgrade head
```

This adds `split_groups`, `split_members`, `split_expenses`, `split_shares`, and `split_settlements`.

### D. Verify

```bash
cd ~/projects/ginfinity
source .venv/bin/activate
python -m py_compile backend/split_api.py backend/split_models.py backend/postgres_app.py
python scripts/test_split_api_sqlite_v091.py
cd web
npx tsc --noEmit
```

Expected test output:

`PASS: SQLite group CRUD, owner-scoped isolation, receipts, precise shares, settlements, reversals`

If an existing FastAPI server is running with `--reload`, it should update automatically after you install the files. Do **not** run a second FastAPI on port 8002. Check the API with:

```bash
curl http://127.0.0.1:8002/
```

Expected `"version":"0.9.1"`. With the existing Next.js server running at `http://127.0.0.1:3000`, open:

**http://127.0.0.1:3000/g-suite/split**

### E. First hands-on test

1. Create **Weekend in NYC** with **You, Alex, Jamie**.
2. Add a **$120** dinner paid by **You**, split equally. Each person should owe $40; your net balance should be +$80.
3. Mark **Alex → You $40** paid. Your net balance should become +$40.
4. Visit Smart Receipts and click **Split** on an existing receipt. Select the group and review the prefilled amount/date.
5. Go back to G Voice and check the existing voice interface still works.

### F. Save this release after testing

Use Git to commit only the actual update files, and tag it `ginfinity-g-split-v091-20261020`. Retain the earlier v0.8.2 and v0.9.0 tags. Do not blindly stage ZIP archives or secrets.

## Validation done while preparing this ZIP

- Python syntax compiled cleanly.
- SQLite integration tests passed: group creation, cents math, ownership isolation, receipt ownership, double-usage prevention, settlement validation, deleting/undoing.
- Alembic migration created and dropped the five new tables in an isolated SQLite test database.
- Updated TS and TSX files passed TypeScript static checks using minimal external-library type stubs. **Run `npx tsc --noEmit` on your complete local project**, as it uses the actual installed React/Next/Clerk types.

## Important limitations

This is a local-development StalkMoney prototype and not a production-ready payment platform. It **does not** send requests to friends, link two accounts, automatically move money, split line-items from the receipt, or import Split entries into the main transaction ledger. Shared-member names live inside the group owner's private account. Multi-device sync and real user invitations are deliberately deferred. Do not confuse recorded repayments with actual transfers.
