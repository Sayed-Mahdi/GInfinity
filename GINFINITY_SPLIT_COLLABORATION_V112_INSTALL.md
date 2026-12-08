# StalkMoney v0.11.2 — G Split Collaboration

**Requires** the G Split v0.10.9 update and database revision `20261022_0015` (Subscriptions v0.11.0), as well as the existing StalkMoney multi-user authentication.

## What's included
- **Fixed Groups list** with internal scrolling and optional search. Choosing a group updates the People list below it.
- **Fixed People list** with internal scrolling, clickable member profiles, connected/invited status, per-group balance, and Add/Invite link entry point.
- **Expenses / Inbox / Activity** workspace tabs in the existing black-and-silver Split Bills screen. Existing finance, receipt, settlements, notifications and Delete Group UI remain.
- **Private per-group Inbox:** persistent messages with author and date, 60 most recent displayed initially, older message pagination, unread badge, per-user read cursor and 15-second open-page refresh. `POST` and `GET` verify the authenticated session belongs to the group. Unclaimed name-only members **cannot** access chat until they use their one-time invitation and sign in.
- **Delete guard:** a group containing messages cannot be silently deleted. No bank transfers, ledger changes or emails are initiated by chat.

## Important: do not overwrite recent unrelated changes
This is a targeted **overlay**, not the full source tree. `web/app/g-suite/split/page.tsx` and its CSS are based on your v0.10.9 G Split release. Other application files (including the newer Subscriptions logo work, G Suite, Imports, G AI and Transactions) are **not** replaced. The integration script edits only the needed router registration, Alembic model import and group deletion guard, idempotently.

## 1. Create a backup BEFORE unzipping
You said you wanted to test updates before committing them. That's okay: don't `git reset --hard` or discard the uncommitted v0.10.5–v0.11.1 changes.

```bash
cd ~/projects/ginfinity
source .venv/bin/activate
mkdir -p ~/ginfinity-backups
umask 077
set -o pipefail
BACKUP="$HOME/ginfinity-backups/before-v112-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$BACKUP"
tar -czf "$BACKUP/code.tar.gz" backend web/app/g-suite/split web/lib scripts  # local source backup; consider private storage
# Do not share the archive; it may contain sensitive local files.
docker compose exec -T postgres sh -c 'exec pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$BACKUP/database.dump"
docker compose exec -T postgres pg_restore -l < "$BACKUP/database.dump" > /dev/null
echo "BACKUPS VERIFIED: $BACKUP"
```

## 2. Install (after downloading the ZIP into Windows Downloads)

```bash
cd ~/projects/ginfinity
ZIP=$(find /mnt/c/Users/sayed/Downloads -maxdepth 1 -type f -iname 'ginfinity-gsplit-collaboration-v112*.zip' -print -quit)
[ -n "$ZIP" ] || { echo 'DOWNLOAD THE ZIP FIRST'; exit 1; }
unzip -o "$ZIP" -d .
python scripts/apply_split_collaboration_v112.py
alembic heads     # expect 20261022_0016
alembic current   # expect 20261022_0015, before upgrade
```

## 3. Migrate and test

Only after confirming the old database revision and backups:

```bash
alembic upgrade head
alembic current  # 20261022_0016 (head)
python scripts/test_split_chat_v112.py
python scripts/test_split_chat_migration_v112.py
python scripts/test_split_collaboration_ui_v112.py
python scripts/test_split_activity_v109.py
python scripts/test_split_compact_v109.py
(cd web && npx tsc --noEmit)
```

## 4. Browser smoke test
Check existing servers before launching duplicates. Open `http://localhost:3000/g-suite/split`; confirm Groups and People scroll *independently*. Click a member to see details; switching groups updates the People list. In Inbox, send a **fictional test message** with an invited second StalkMoney account; verify receipt and the unread badge, then try access from a third uninvited account (must be denied). Check the existing expense/receipt/edit/settle/activity controls. Do not record real settlements unless money changed hands.

**Limitations:** Messages are text-only; no attachments, typing indicator, live WebSocket transport, email/push alerts or encryption end-to-end. Notifications are in-app through polling. Before using real private conversations in a public deployment, review production authorization, abuse protection, data retention, backups and encryption policies. The previously reported v0.10.5 Transactions runtime error is outside this patch and should be validated separately.

## Rollback
Restore code from the backup archive or saved Git checkpoint; for database downgrade, back up again and only downgrade to `20261022_0015` after restoring old code. Downgrade removes the new chat message tables and their contents, so DO NOT downgrade if you want to preserve messages. Your existing expense/notification tables remain.
