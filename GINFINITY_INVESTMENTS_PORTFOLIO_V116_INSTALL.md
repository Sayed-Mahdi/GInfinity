# StalkMoney v0.11.6 — Investments Portfolio List & Logos

## Scope

This is a **frontend-only** update to Investments. It does not change PostgreSQL,
FastAPI, trade history, cost basis calculations, user authentication, Budgets,
Goals, Accounts, Subscriptions, G Split, or G AI.

### Included

- Compact Investments heading, Add Asset modal, four existing financial summaries.
- Full-width, scrollable Portfolio Holdings list. Click a holding to update the
  fixed-position detail section with shares, average cost, marked price, cost
  basis, holding value, unrealized P/L, and price date.
- Recognizable **company logos beside holdings and detail headers**: 150+
  ticker mappings for common stocks, ETFs and cryptocurrencies. Uses the
  **existing Subscription brand catalog** to resolve additional company names.
  Attempts Simple Icons CDN, then a website favicon, then a fallback initial.
- Record Trade, Update Price, View All trade history, Undo latest trade, and
  protected deletion of empty assets—all through existing API calls.
- A Connect Brokerage dialog that clearly states **not available**; it does
  not collect credentials or pretend to connect anything.
- An optional safe AppShell helper to hide duplicate Investments breadcrumb
  (does not replace existing AppShell file).

### Not included

No actual brokerage connections, trade execution, live stock quotes, automatic
portfolio repricing or paid market-data provider. These need provider contracts,
permissions, backend integration and testing. Until then, displayed values are
based on the **manual price snapshot** and **manual trading records** already
in StalkMoney. Portfolio Value may be a partial valuation when assets are unpriced.

## Install — use Ubuntu WSL terminal, not PowerShell

1. Download `ginfinity-investments-portfolio-v116.zip` to Windows Downloads.
2. Back up existing Investments code (and optionally Git-checkpoint the project):

```bash
cd ~/projects/ginfinity
source .venv/bin/activate
mkdir -p ~/ginfinity-backups
BACKUP="$HOME/ginfinity-backups/investments-before-v116-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$BACKUP"
cp web/app/investments/page.tsx "$BACKUP/"
[ ! -f web/app/investments/investments.module.css ] || cp web/app/investments/investments.module.css "$BACKUP/"
cp web/components/app-shell.tsx "$BACKUP/"

unzip -o /mnt/c/Users/sayed/Downloads/ginfinity-investments-portfolio-v116.zip -d .
python scripts/test_investments_ui_v116.py
python scripts/apply_investments_shell_v116.py
cd web && npx tsc --noEmit
```

3. If the TS check passes, refresh `http://localhost:3000/investments`.
   If the app is not running, start your existing backend and frontend as usual.
4. Test selecting each existing asset, adding an asset, recording a *manual*
   buy/sell, setting a manual price and toggling trade history. Use test records
   if you don't want to change your actual holdings.
5. Only commit to Git after seeing it work in your browser.

## Logo architecture and privacy

The new logo component reuses StalkMoney's v0.11.1 Subscription brand resolver
for unfamiliar company names and adds an Investment ticker catalog for accurate
symbol-based matching. No external logo is treated as proof of an asset identity.

The browser contacts `cdn.simpleicons.org` and sometimes Google's public favicon
service to obtain images. They may receive the visitor's IP and the brand/domain
requested. No account ID, balances, ticker quantities, prices, session token or
other personal finance data are embedded in those image URLs. Requests omit
referrer. For production, review brand/trademark terms and prefer self-hosting
approved brand assets to minimize third-party requests.

### Dependency

`web/lib/subscription-brand-catalog.ts` is required and should already exist
from your v0.11.1 logo update. This ZIP does not replace it or your existing
Subscription page. If it is missing, install v0.11.1 first.

## Roll back

From the saved backup directory, restore `page.tsx`, the stylesheet if present,
and `app-shell.tsx`. You can leave the new logo/catalog files unused; deleting
them after restoring also restores the previous file inventory. No migration or
financial data rollback is needed.
