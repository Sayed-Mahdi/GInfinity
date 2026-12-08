# StalkMoney v0.11.8 — Automatic Market Prices (Finnhub, developer integration)

## What this update does

- Keeps the approved v0.11.7 Investments layout: four cards, two equal-height side-by-side panels, logo tiles, independent scrolling, selected holding details, and embedded trade history.
- Adds a **read-only, authenticated FastAPI quote endpoint**: `GET /api/planning/investments/market-prices`.
- When a valid Finnhub quote exists for a held **stock or ETF**, the UI temporarily uses it to calculate that holding's market value and unrealized P/L. The Portfolio Value card automatically recomputes its dollar/percentage gain below the value.
- Polls around every **90 seconds** while the dashboard is visible. Backend caches quotes and restricts the number of calls; updates are **not tick-by-tick streaming** and exchange/provider data may be delayed or unavailable.
- Shows source and as-of timestamps for selected holdings. **Market** labels distinguish external quotes from manually recorded prices.
- Provides an **Automatic prices on / Manual prices only** toggle, Refresh Quotes button, and manual fallback for unavailable quotes/unsupported assets.
- Changes **no investment prices in PostgreSQL**: recorded transactions, cost basis, manual price snapshots, and realized P/L remain as before.
- **Does not** sync brokerage accounts, execute trades, connect a bank, cover crypto or all international securities, or guarantee instantaneous quotes.

## Requirements

- An existing StalkMoney installation with Investments v0.11.7.
- A Finnhub account and API key from [Finnhub](https://finnhub.io/). An account's plan determines its exchange coverage and quote latency.
- For a local/private prototype only, use an API key permitted by its terms. **Do not use individual/personal licenses for a public commercial StalkMoney product without provider permission.** Finnhub offers commercial licenses with redistribution rights through Enterprise agreements: https://api.finnhub.io/pricing-startups-and-enterprise.
- Backend FastAPI normally on `127.0.0.1:8002`; Next.js normally on `localhost:3000`.

## Step 1 — Backup and install in WSL

Download `ginfinity-investments-market-prices-v118.zip` to the Windows Downloads directory.

```bash
cd ~/projects/ginfinity
source .venv/bin/activate
set -e
mkdir -p ~/ginfinity-backups
BACKUP="$HOME/ginfinity-backups/investments-before-v118-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$BACKUP"
cp backend/postgres_app.py "$BACKUP/postgres_app.py"
cp web/app/investments/page.tsx "$BACKUP/page.tsx"
cp web/app/investments/investments.module.css "$BACKUP/investments.module.css"

unzip -o /mnt/c/Users/sayed/Downloads/ginfinity-investments-market-prices-v118.zip -d .
python scripts/apply_market_prices_v118.py
python scripts/test_market_price_service_v118.py
python scripts/test_market_prices_ui_v118.py
(cd web && npx tsc --noEmit)
```

**No Alembic migration and no database restoration/upgrade are needed.** The app's main backend file is amended only to register a separate router; no other router files or old features are replaced.

## Step 2 — Set up Finnhub without exposing your key

Open the terminal that runs the **backend**. Press `Ctrl+C` to stop that backend first, then run:

```bash
cd ~/projects/ginfinity
source .venv/bin/activate
read -rsp "Finnhub API key (hidden): " FINNHUB_API_KEY; echo
export FINNHUB_API_KEY
uvicorn backend.postgres_app:app --reload --host 127.0.0.1 --port 8002
```

**Do not paste the API key into chat, source code, the frontend, Git, or shell history.** This environment variable is temporary to that backend terminal. The frontend can remain running (`npm run dev` in its own terminal). For production, use a proper backend secret manager.

Without `FINNHUB_API_KEY`, the app shows **Market prices not configured** and retains your manual marks. An invalid or quota-limited key leaves your manual prices intact too.

## Step 3 — Verify the app

Open http://localhost:3000/investments and refresh if necessary.

1. Look for the quote status strip and `Automatic prices on` button.
2. For covered stocks/ETFs with available quotes, My Holdings should show a **Market** marker. Selecting one should show **Market price** and the quote's as-of timestamp. The Portfolio Value and P/L should reflect the fetched prices.
3. Click **Manual prices only**. The saved manually entered values should return. Toggle back to automatic to use available quotes again.
4. Open Record Trade, Update Price, and Trade History. Their existing forms/actions should still work. Manual Update Price sets a fallback; a valid automatic quote takes precedence until the automatic setting is disabled.
5. Disconnect the API key and restart the backend, or try a ticker without coverage. The page should still work, using saved price records or showing Unpriced.

**Note:** A 90-second check does not mean each provider quote is less than 90 seconds old; check the source `as of` time. Markets close on weekends and holidays, and the provider may expose delayed quotes on your account plan.

## Rollback

```bash
cp "$BACKUP/postgres_app.py" backend/postgres_app.py
cp "$BACKUP/page.tsx" web/app/investments/page.tsx
cp "$BACKUP/investments.module.css" web/app/investments/investments.module.css
```

The additional `backend/market_prices_api.py`, `web/lib/market-prices-api.ts` and scripts can remain unused or be removed after rollback. Never roll back the database for this update—it isn't changed.

## Scope of local verification

Offline backend provider tests, API/auth/quote source structural checks, router installation idempotence, and TS/TSX syntax transpilation passed. **A real Finnhub API call and full Next.js project typecheck were not run in this sandbox**, because no API key or full running user installation is available. Run `npx tsc --noEmit` in your actual project, then inspect real prices and timestamps in browser before committing to Git.
