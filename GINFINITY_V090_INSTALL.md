# StalkMoney v0.9.0 — Intelligent Finance AI

**Base:** the committed `ginfinity-voice-mode-v082-20261020` checkpoint (`50fa916`).
The ZIP contains only new/updated files, not a copy of the whole app. Overlay it onto your existing `~/projects/ginfinity` folder. It preserves the v0.8.2 black/silver UI and conversational voice mode.

## What's new

- **Search old receipts and products**, not just the last 100 shown by the receipts page. Search uses the signed-in user's own database rows. Results are capped at 50.
- **Re-scan an original saved receipt with your local vision/OCR models**. Suggestions appear in the editor and do **not** replace saved items until you click **Save corrected products**.
- **Receipt review warnings**: reject summary/payment lines masquerading as products; flag products that do not add up to a displayed total after tax. Discounts, fees, and blurry text can still lead to warnings that require manual review.
- **Prevent likely double-entry** when adding an expense from a receipt. A same-amount expense within one day requires explicit confirmation. You can also select Receipt Only and match the existing transaction.
- **G AI historical receipt retrieval**, e.g., "When did I buy my TV?" and "What did I purchase at Walmart?", if the saved records contain those names.
- **Verified spending insights**: compares the current month and previous month from **recorded transactions only**, with a compact expandable panel in G AI. It never adds receipt totals to ledger spending.
- **StalkMoney backend version 0.9.0**. The existing voice experience is deliberately untouched.

These additions are *not* a guarantee of perfect recognition on damaged/blurry receipts. The local Qwen3.5 and GLM-OCR models still need to be installed and running for AI re-scanning.

## Install on VS Code Ubuntu/WSL

1. Download `ginfinity-intelligent-finance-v090.zip` from ChatGPT into Windows Downloads.
2. Ensure you're in the correct WSL project folder, then run:

```bash
cd ~/projects/ginfinity
ZIP=$(find /mnt/c/Users/sayed/Downloads -maxdepth 1 -type f -iname 'ginfinity-intelligent-finance-v090*.zip' -print -quit)
if [ -z "$ZIP" ]; then
  echo 'ZIP NOT FOUND: Download it from ChatGPT first.'
else
  unzip -o "$ZIP" -d .
fi
```

3. Verify the files and run the built-in **read-only tests**:

```bash
cd ~/projects/ginfinity
source .venv/bin/activate
python -m py_compile backend/g_ai.py backend/financial_insights.py backend/receipts_api.py backend/receipt_quality.py backend/postgres_app.py
python scripts/smoke_v090.py
cd web
npx tsc --noEmit
```

4. Your FastAPI backend was previously started with `--reload`, so it should reload on changes. Check it:

```bash
curl http://127.0.0.1:8002/
```

Expected version field: `"version":"0.9.0"`. If it still shows 0.4.0, stop and restart the **existing** FastAPI process once. Do not start a second instance on port 8002. Likewise, use the existing Next.js dev server on port 3000 or restart it if it has stopped.

5. Visit `http://127.0.0.1:3000/g-suite/receipts`. Try searching `Walmart`, `TV`, or a remembered product. Click a saved receipt with its original image and choose **Re-scan products with AI**. Review results before confirming changes. Try `http://127.0.0.1:3000/g-ai` and expand **Spending intelligence**.

## Important data boundaries

- Existing Postgres receipts, transactions, image bytes, and Clerk accounts stay in your existing database. **No new migration is required**.
- This update does not include or overwrite `.env`, passwords, database backups, or other users' records.
- A receipt re-scan is *suggestions only*; a new expense is created only if you explicitly select it and save.
- Voice Mode v0.8.2 and its backend `/api/g/transcribe` code are not replaced by this ZIP.
- The app remains a **local prototype**, not a publicly deployed hardened service.

## Validation performed when packaging

- Compiled the Python module changes.
- Verified receipt-item filtering and arithmetic checks on the example Walmart TV/candy totals.
- Verified owner-scoped financial comparisons using a simulated in-memory SQLAlchemy database.
- Verified receipt search by merchant and saved product name against a simulated database with a second user's records.
- Parsed the updated TS/TSX with the TypeScript compiler.

Live Ollama inference and complete Next.js TypeScript compilation must be verified on **your own WSL machine** using the above commands; this package creator cannot access your running servers.

## Before the next checkpoint

Once working, inspect `git status` and commit/tag v0.9.0. Your existing v0.8.2 tag remains intact. Do not `git add .` blindly; the project may still contain untracked ZIPs.
