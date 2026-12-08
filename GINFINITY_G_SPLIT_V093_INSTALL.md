# StalkMoney v0.9.3 — G Split receipts, sharing and editable totals

This is a **patch to the currently working v0.9.2**, not a complete application.
The original black/silver G Suite layout, v0.9.2 invitations and activity history,
G Voice and Smart Receipts UI are preserved.

## Changes

- Two adjacent buttons in the existing **Add/Edit expense** form: **Use saved receipt** and **Upload receipt**.
- Use saved receipt opens a selector (no additional G Suite card). Selecting a receipt explicitly copies its stored JPG/PNG/WEBP/PDF **into the group expense**, where linked accounts can download that one attachment. It never grants group access to the owner's personal receipt vault. Saved receipts without an original stored file can still link reviewed facts, but there is no file to share.
- Upload receipt permits a **maximum 5 MB JPG, PNG, WEBP or PDF**, runs the existing local AI preview, and lets the uploader review/edit title, total and date before saving. The original is attached to the split expense in PostgreSQL, with a group-authorized download route. No expense transaction is created in the personal ledger.
- Optional checkbox **Also save to my private Smart Receipts** saves an *additional personal receipt-only record* when uploading, without creating another transaction. An existing identical receipt is reused. This checkbox is off by default.
- The split amount is **always editable**. An edited split total can differ from the source receipt total (e.g., tips, reimbursements), and changes are recorded in G Split's existing revision/activity history. Repayment protection and edit-conflict checks remain.
- Attachment change/replacement and removal are available on expense edits; attachment history contains the filename and upload timestamp. Individual members cannot access group files unless they are linked to that same group.

## Important production notes

- Data is stored in **your PostgreSQL database**. A group-scoped file is copied when the user chooses it; people you invite to the group can download that copy. **Only share receipts you are comfortable showing other members** (receipts can include names, addresses, or card details).
- The personal Smart Receipts vault is never exposed by the group receipt endpoint. The group file endpoint requires authenticated membership. Files are delivered with `Cache-Control: private, no-store` and a download disposition.
- Multi-account group joins only work when all accounts access **the same backend and database**. Your `127.0.0.1` development app is not available on your friends' devices. Do not publish the developer server to the internet: production needs HTTPS, security review, backups, session enforcement, rate limits, and more.
- This is an MVP, not a production security certification. We tested core logic against SQLite and syntax against TypeScript declaration stubs; your environment requires full integration verification.

## 1. Save v0.9.2 and back up your data **before** installing

The last version committed to Git was v0.9.1, so v0.9.2 may be uncommitted. Run `git status --short` and verify the changed source files before staging. Do **not** commit `.env` files or downloaded ZIP archives. Commit/tag v0.9.2 before unzipping the update, then create a fresh PostgreSQL backup.

Example database backup from WSL Bash, with Postgres running in Docker:

```bash
cd ~/projects/ginfinity
mkdir -p ~/ginfinity-backups
umask 077
set -o pipefail
BACKUP="$HOME/ginfinity-backups/g-split-before-v093-$(date +%Y%m%d-%H%M%S).dump"
docker compose exec -T postgres sh -c 'exec pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$BACKUP" && \
docker compose exec -T postgres pg_restore -l < "$BACKUP" > /dev/null && \
echo "DATABASE BACKUP VERIFIED: $BACKUP"
```

Note: backup verification checks that the archive's table of contents can be read; it is not a full test restoration.

## 2. Install after backing up

Download `ginfinity-g-split-v093.zip` to Windows Downloads, then:

```bash
cd ~/projects/ginfinity
ZIP=$(find /mnt/c/Users/sayed/Downloads -maxdepth 1 -type f -iname 'ginfinity-g-split-v093*.zip' -print -quit)
if [ -n "$ZIP" ]; then unzip -o "$ZIP" -d . && echo "G SPLIT V0.9.3 INSTALLED"; else echo "DOWNLOAD ZIP FIRST"; fi
```

## 3. Verify migration, then upgrade

The new migration installs **only additive columns** on `split_expenses`, preserving existing records:

```bash
cd ~/projects/ginfinity
source .venv/bin/activate
alembic heads    # expect 20261021_0010 (head)
alembic current  # expect 20261021_0009 before upgrade
alembic upgrade head
alembic current  # expect 20261021_0010 (head)
```

## 4. Run tests and refresh

```bash
cd ~/projects/ginfinity
source .venv/bin/activate
python scripts/test_split_receipts_v093.py
python scripts/test_split_collaboration_v092.py
cd web
npx tsc --noEmit
```

Old v0.9.2 collaboration tests remain valid; the ZIP only contains the new v0.9.3 test script, so the earlier script must already be installed.

If your backend is still listening on port 8002 with `--reload`, it will reload; if the Next.js server is running on port 3000, it will hot-reload. **Do not start duplicate servers.** Visit `http://127.0.0.1:3000/g-suite/split` and press Ctrl+Shift+R.

## 5. Manual verification (recommended before tagging)

1. Open G Suite → Split Bills → a group → Add expense.
2. Confirm two buttons appear horizontally: **Use saved receipt** and **Upload receipt**.
3. Upload a sample JPG/PNG; review/edit all auto-extracted details; save an equal split.
4. Verify the expense lists a **Receipt** download action. If another account has joined this group, verify that account can download it; a non-member must be denied.
5. Edit the split amount and save. Check the **Edited by** badge and the Group activity history.
6. In another expense, select an existing Smart Receipt. Confirm its original is shareable only if one was previously stored, and no duplicate personal expense is created.
7. Use a new upload with the optional checkbox on; verify it also appears in *your own* Smart Receipts. Without the checkbox it should exist only as a group attachment.

## Patch contents

- `backend/split_api.py`
- `backend/split_models.py`
- `backend/postgres_app.py` (version string only)
- `backend/migrations/versions/20261021_0010_split_receipt_sharing.py`
- `web/app/g-suite/split/page.tsx`
- `web/app/g-suite/split/split.module.css`
- `web/lib/api.ts`
- `scripts/test_split_receipts_v093.py`
- `GINFINITY_G_SPLIT_V093_INSTALL.md`
