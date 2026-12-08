# StalkMoney — local development MVP

A Google Drive–backed, single-user financial tracker prototype. Financial records are **only persisted in the configured Google Drive folder**. OAuth credentials (not financial data) are saved locally in `.auth/token.json` for development.

## Setup

1. Create a Google Cloud project, enable **Google Drive API**, configure OAuth consent, and create an **OAuth Desktop application**. Download the client JSON as `.auth/client_secret.json`.
2. Create a private folder in Google Drive and copy its folder ID from its URL.
3. From this project directory:

```bash
python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
```

4. Copy `.env.example` to `.env` and set `GOOGLE_DRIVE_FOLDER_ID`.
5. Run `python backend/authorize.py` once; sign into Google in the browser.
6. Start with `uvicorn backend.main:app --reload` and open http://127.0.0.1:8000

**Scope note:** This local OAuth setup uses `drive` scope to access an arbitrary existing folder supplied by ID. Narrower `drive.file` access generally requires a Google Picker / user selection workflow. Do not deploy this development OAuth design as a public multiuser service.

## Implemented
- Google Drive is the only financial-record persistence layer
- Validate Drive folder access
- Create `transactions.json` only if absent
- Add, list, edit, delete transactions, and calculate monthly income, expenses and savings
- Save confirmation only after Drive API success; read-after-write verification
- In-memory pending form values on write failure; refresh from Drive
- Export transactions CSV

## Not yet implemented
Production-grade OAuth/multiuser sessions; atomic cross-device writes; Drive backups/restore; accounts, goals, budgets, PDF imports, AI, CUDA, and comprehensive tests. **Do not use for critical financial records yet.** The revision check reduces stale writes but is not an atomic compare-and-swap; concurrent writers can still race.

No real Google account was connected or tested during generation.
