# StalkMoney v0.9.4 — G Receipt Vault

This is an additive update on your **committed v0.9.3** version. It keeps the existing G Suite home layout, Smart Receipts, G Split, G AI and voice UI. The Receipt Vault opens from the existing G Suite card; do not add a second sidebar navigation item.

## What's included

- Existing personal Smart Receipts appear automatically; **receipt files and transaction entries are not copied or duplicated**.
- Organize receipts and private financial documents with folders, tags, notes and favorites.
- Search saved merchants, products, categories, notes and document titles across receipt dates.
- Upload standalone JPG/PNG/WEBP/PDF documents (5 MB maximum), show the original in a preview and download it.
- Owner-only access to Vault APIs, original files and metadata. G Split group membership does not grant access to private Vault documents.
- Deleting a standalone Vault document does **not** delete Smart Receipts or group receipts.
- Local PostgreSQL storage; no AI calls or expense creation when adding a standalone document.

## Contents

```text
backend/vault_models.py
backend/vault_api.py
backend/postgres_app.py
backend/migrations/versions/20261021_0011_receipt_vault.py
web/app/g-suite/page.tsx
web/app/g-suite/vault/page.tsx
web/app/g-suite/vault/vault.module.css
web/lib/api.ts
scripts/test_vault_v094.py
GINFINITY_RECEIPT_VAULT_V094_INSTALL.md
```

## Safe upgrade

1. Confirm Git points to `ginfinity-g-split-v093-20261020` and has no unstaged code changes beyond the three old ZIP archives:

   ```bash
   cd ~/projects/ginfinity
   git log -1 --oneline
   git status --short
   ```

2. Take a fresh PostgreSQL **backup before installing / migrating**:

   ```bash
   cd ~/projects/ginfinity
   docker compose up -d postgres
   mkdir -p ~/ginfinity-backups
   umask 077
   set -o pipefail
   BACKUP="$HOME/ginfinity-backups/g-vault-before-v094-$(date +%Y%m%d-%H%M%S).dump"
   docker compose exec -T postgres sh -c \
     'exec pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$BACKUP" && \
   docker compose exec -T postgres pg_restore -l < "$BACKUP" > /dev/null && \
   echo "DATABASE BACKUP VERIFIED" && ls -lh "$BACKUP"
   ```

3. Download the ZIP to Windows Downloads and extract:

   ```bash
   cd ~/projects/ginfinity
   ZIP=$(find /mnt/c/Users/sayed/Downloads -maxdepth 1 -type f \
     -iname 'ginfinity-receipt-vault-v094*.zip' -print -quit)
   test -n "$ZIP" && unzip -o "$ZIP" -d . && echo 'G VAULT FILES INSTALLED'
   ```

4. Inspect the migration head and current version. Must be head `20261021_0011`, current `20261021_0010`:

   ```bash
   alembic heads
   alembic current
   ```

5. Only after backup verification and migration head validation:

   ```bash
   source .venv/bin/activate
   alembic upgrade head
   alembic current
   python scripts/test_vault_v094.py
   cd web && npx tsc --noEmit
   ```

6. Open `http://127.0.0.1:3000/g-suite` and select Receipt Vault. For a direct link, open `http://127.0.0.1:3000/g-suite/vault`. If the frontend is stopped, run `cd ~/projects/ginfinity/web && npm run dev`; if the backend is stopped, run `cd ~/projects/ginfinity && source .venv/bin/activate && uvicorn backend.postgres_app:app --reload --host 127.0.0.1 --port 8002`. Avoid starting duplicate servers on ports 3000 / 8002.

7. Test: an existing receipt appears, folder and tags are saved, a PDF/image is uploaded and previewed, folder filtering works, and no ledger transactions are created.

## Notes / limitations

- This release organizes **private receipts** and **private standalone documents**. Do not use it for files you intend to share with a group; shared G Split expense attachments remain a separate explicit action.
- New Vault document uploads are stored inside the local PostgreSQL database, not in an external cloud or file host. Keep backups secure. Migration adds tables but does not alter existing receipts.
- Historic receipts saved before original-file storage was introduced may have **no image/PDF to preview**; their recorded details still appear in the Vault.
- Search currently returns up to 250 matching items of each type, with a notice when additional results may exist. Narrow the search to locate older records.
- Only JPG, PNG, WEBP or PDF are accepted, verified by file signature, with a 5 MB per-document size cap.
- The standalone document uploader does **not** parse PDFs or extract OCR. Use Smart Receipts to scan purchased receipts first.
- Tests here were performed on an isolated SQLite database with local TypeScript stubs and a migration DDL test. You must verify the full installed app and database on your computer.
- Once verified, use `git add` on the listed app files and commit/tag v0.9.4 (exclude downloaded ZIPs and secrets).
