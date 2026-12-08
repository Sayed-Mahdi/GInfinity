# StalkMoney v0.10.9 — G Split compact UI + member notifications

## Included
- Clean, compact Split Bills header and three financial summary cards.
- Groups list with a selected-group workspace and only one header Add expense action.
- Add member / Invite link popup. Invites remain one-use and expire after seven days. Only signed-in users who claim an invite on the same StalkMoney backend/database see group updates.
- Owner-only Edit group dialog with Rename and guarded Delete (only empty groups without financial history or connected accounts).
- In-app Activity & notifications: expenses, edits, repayments/reversals, group renames, member adds/joins/disconnects and invite creation appear in the shared audit. Members receive unread notices and can clear **their own** unread list; shared audit data remains. Existing 20-second foreground refresh remains in place. No email or push notification integration.
- Financial ledger, receipt data, share calculation and group audit history are not migrated or changed by this update.

## BEFORE installing
1. **Backup PostgreSQL** (custom format) and verify the backup archive. Do not commit a database backup or credentials to Git.
2. Your StalkMoney v0.10.5 Transactions browser error is a separate issue: this package does **not** modify Transactions.
3. This is an overlay, not a full app replacement. It changes only seven app files plus tests/documentation. Your existing source was assembled from v0.9.5 and the sequential v0.10.x updates, so review `git diff` if you have made local custom changes to these seven files.

## Install (Windows Downloads into WSL)
```
cd ~/projects/ginfinity
ZIP=$(find /mnt/c/Users/sayed/Downloads -maxdepth 1 -type f -iname 'ginfinity-gsplit-compact-activity-v109*.zip' -print -quit)
[ -n "$ZIP" ] || { echo 'DOWNLOAD ZIP FIRST'; exit 1; }
unzip -o "$ZIP" -d .
```

## Database (migration REQUIRED)
```
cd ~/projects/ginfinity
source .venv/bin/activate
alembic heads              # 20261021_0014 (head)
alembic current            # should be 20261021_0013 before upgrade
alembic upgrade head
alembic current            # 20261021_0014 (head)
```
**The migration creates one small table** `split_notification_cursors`. Existing audit events remain untouched, and existing group members are initialized as having already cleared past notices, to avoid flooding them with historical notifications.

## Automated checks
```
cd ~/projects/ginfinity
source .venv/bin/activate
python scripts/test_split_activity_v109.py
python scripts/test_split_migration_v109.py
python scripts/test_split_compact_v109.py
python scripts/test_split_collaboration_v092.py
python scripts/test_split_receipts_v093.py
(cd web && npx tsc --noEmit)
```

## Manual browser test
- Check both local services; do not launch duplicates. Backend usually `http://127.0.0.1:8002`, Next.js `http://127.0.0.1:3000`.
- Open `http://localhost:3000/g-suite/split`.
- Verify group controls; rename group and see activity from another connected account.
- Clear notifications on one account; audit trail and the other account's unread alerts remain.
- Try deleting a group with expenses: it must reject. A new empty, unshared test group may be deleted after confirmation.
- Verify expense create/edit and receipts still work. Don't mark settlements paid unless money genuinely changed hands.

## Restore if needed
Use the pre-install Git/files backup and PostgreSQL dump. Do **not** run `git reset --hard` blindly if your v0.10.5–v0.10.8 changes are uncommitted. The migration can be downgraded to `20261021_0013` **only after** rolling back code that depends on notifications; downgrading deletes the new notification cursors but not the old group audit trail.
