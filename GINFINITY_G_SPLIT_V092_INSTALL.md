# StalkMoney G Split v0.9.2 — Compact, Editable, Collaborative

## Requirements
- Start from working StalkMoney v0.9.1 and PostgreSQL migration `20261020_0008`.
- Git checkpoint of your v0.9.1 files is recommended before installing. ZIP archives shouldn't be committed.
- This is a locally developed MVP; inviting another account requires that both accounts reach the same StalkMoney FastAPI/PostgreSQL service. A local `127.0.0.1:3000` URL is **not reachable from a friend's device**. Do not publish the development server directly to the internet; production requires HTTPS, secure hosting, Clerk configuration, backups, rate limiting and a security review.

## Files changed
- `backend/split_models.py` — linked members, invitation and append-only activity models, revision tracking.
- `backend/split_api.py` — restricted invites, one-time invitation acceptance, editing with conflict checks, disconnect, activity log.
- `backend/postgres_app.py` — reports `0.9.2`, retains all current routes.
- `backend/migrations/versions/20261021_0009_split_collaboration.py` — additive migration from 0008.
- `web/app/g-suite/split/page.tsx`, `split.module.css` — denser panel layout, editing, invitations, refresh and change history.
- `web/lib/api.ts` — API types and new endpoints.
- `scripts/test_split_collaboration_v092.py` — isolated integration tests.

## Install
Download `ginfinity-g-split-v092.zip` into Windows Downloads. From VS Code WSL Bash:

```bash
cd ~/projects/ginfinity
ZIP=$(find /mnt/c/Users/sayed/Downloads -maxdepth 1 -type f -iname 'ginfinity-g-split-v092*.zip' -print -quit)
if [ -z "$ZIP" ]; then echo 'DOWNLOAD ZIP FIRST'; else unzip -o "$ZIP" -d .; fi
```

**Back up PostgreSQL before schema migration.** A previous backup is useful but take a fresh one if data has changed. Use your configured database backup process rather than copying database files by hand.

```bash
cd ~/projects/ginfinity
source .venv/bin/activate
alembic heads  # expect 20261021_0009
alembic current  # expect 20261020_0008
alembic upgrade head
alembic current  # expect 20261021_0009
python scripts/test_split_collaboration_v092.py
cd web && npx tsc --noEmit
```

Existing FastAPI `--reload` should automatically load the new code. If your frontend dev server is already running, it should also reload. Do not start duplicate servers. Open `http://127.0.0.1:3000/g-suite` and click **Split Bills**.

## How to use
- The desktop view uses tighter spacing and independent vertical scrolling for longer group and expense lists, keeping the overall dashboard within a typical desktop viewport. Mobile/tablet layouts continue to scroll normally.
- Edit a saved expense using the pencil next to it, then **Save changes**. The entry shows **Edited · [member]**; open **Group activity** to see the previous and new fields. Old percentage splits open as exact custom amounts for edits because the prior database stored cents, not the original percentage inputs.
- When settlements exist, balance-changing edits are blocked until repayments are reversed; text/date-only edits are allowed.
- A group owner creates a *named* member (if not already present), clicks **Invite** beside the unlinked member and shares the single-use link privately. It expires after 7 days. The other person signs in with their own StalkMoney account on the **same deployed service** and clicks **Join group**. The account is linked to that exact member's existing split shares.
- The owner can **Disconnect** another linked account without erasing its historic shares or activity. An invited account can view and change shared group expenses/settlements; activity records the member name and time. Changes auto-refresh every ~20s if the page isn't in an edit form; **Refresh** is also available.
- This feature **does not move money**, publish groups publicly, or invite somebody whose separate installation uses a different database.

## Notes and limitations
- Previous records continue to work; the migration backfills the creator's own group member with their authenticated account ID.
- The activity feed records new changes after this migration; it cannot recover changes made before activity tracking existed.
- This is an MVP, not a security-audited production collaborative finance service. Distribute invite links only to intended recipients.
- The ZIP intentionally does not overwrite the G Suite landing page or app-shell navigation that you recently fixed.
