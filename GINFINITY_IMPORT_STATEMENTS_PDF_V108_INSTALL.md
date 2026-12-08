# StalkMoney v0.10.8 - Centered Import Statements + PDF support

## Changes

- The full-width empty state becomes a vertically stretched, centered card.
- The upload form is a narrow, vertically stacked popup, visually distinct from the Import guide dialog.
- File selection supports UTF-8 CSV and **text-based table PDFs**; preview and approval are unchanged.
- PDFs are processed in memory using PyMuPDF; the original bytes are not saved as statement files.
- PDF extraction uses required Date + Description + Amount (or Debit/Credit) columns, excludes Balance, and normalizes through the existing CSV transaction parser, keeping fingerprint duplicate protection, transfer review and confirm-time source-file hash checks.
- PDF requires selectable text and an unambiguous table. **Scanned/image-only PDFs, password-protected PDFs, and unrecognized layouts are not supported**; use a CSV export. Never approve extracted rows without verifying the dates, signs and amounts.
- CSV limit remains 2 MB / 1,000 rows. PDF limit is 8 MB, 20 pages, and 1,000 rows. USD only.
- No database migration. Accounts and Transactions UI files are not part of this patch.

## Install on your WSL machine

**Prerequisite:** v0.10.7 is installed, and the backend is already configured.

1. Keep your v0.10.4 Git checkpoint safe. Make a file backup of the current imports files and backend importer before installing.

```bash
cd ~/projects/ginfinity
mkdir -p ~/ginfinity-backups
BACKUP="$HOME/ginfinity-backups/imports-before-v108-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$BACKUP"
cp backend/imports_api.py "$BACKUP/imports_api.py"
cp web/app/imports/page.tsx "$BACKUP/page.tsx"
cp web/app/imports/imports.module.css "$BACKUP/imports.module.css"
```

2. Install the PDF text-processing dependency in your **StalkMoney virtual environment** (PyMuPDF; no external network requests for statement contents):

```bash
source .venv/bin/activate
python -m pip install 'pymupdf>=1.24,<2'
```

3. Unzip `ginfinity-import-pdf-v108.zip` from Windows Downloads into `~/projects/ginfinity`:

```bash
ZIP=$(find /mnt/c/Users/sayed/Downloads -maxdepth 1 -type f -iname 'ginfinity-import-pdf-v108*.zip' -print -quit)
if [ -n "$ZIP" ]; then unzip -o "$ZIP" -d .; else echo 'DOWNLOAD THE ZIP FIRST'; fi
```

4. Run checks:

```bash
python scripts/test_pdf_import_v108.py
python scripts/test_imports_compact_v107.py
(cd web && npx tsc --noEmit)
```

5. Restart FastAPI if it doesn't reload automatically. If your backend is already running with `--reload`, you should not start a second process. The frontend refreshes automatically in Next.js dev mode.

6. Open `http://localhost:3000/imports`. Check that the centered card and upload modal look right. Test with a **fictional** text-based PDF or CSV, preview rows, and only import if you intend to create real transactions. Do not approve actual bank transactions until you review all extracted amounts and dates.

## Rollback (code only)

```bash
cp "$BACKUP/imports_api.py" backend/imports_api.py
cp "$BACKUP/page.tsx" web/app/imports/page.tsx
cp "$BACKUP/imports.module.css" web/app/imports/imports.module.css
```

The optional PyMuPDF dependency need not be uninstalled for rollback. No database migration is involved.

## Files included

- `backend/imports_api.py` (CSV+PDF selection, hash verification remains)
- `backend/import_pdf.py` (in-memory conservative text PDF table extraction)
- `web/app/imports/page.tsx` (copy + PDF accept)
- `web/app/imports/imports.module.css` (centered vertical card + modal)
- `scripts/test_pdf_import_v108.py` (fixture PDF tests; isolated from real DB)
- `scripts/test_imports_compact_v107.py` (previous UI regression checks updated for both formats)
- `GINFINITY_IMPORT_STATEMENTS_PDF_V108_INSTALL.md`
