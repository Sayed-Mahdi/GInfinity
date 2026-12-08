# StalkMoney Investments v0.11.7 — Streamlined Two-Panel Portfolio

A frontend-only patch to v0.11.6 / v0.11.6.1 Investments. No database migration, backend changes, live market data or brokerage sync.

## What's included

- Four compact summary cards: **Portfolio Value** (unrealized return shown below in green/red), **Total Invested**, **Realized P/L**, and **Holdings**.
- Portfolio percentage calculated from priced positions only, so unpriced positions cannot distort the reported return. When any holding is unpriced, the portfolio value is marked as partial.
- One **fixed-height My Holdings panel** on the left. Only its holdings list scrolls.
- One **fixed-height Holding Details panel** on the right, which changes with the selected asset. Trade History is inside this panel with its own scrollbar, and the existing View All / Undo latest features are preserved.
- Recognizable company logos and fallback icons from the v0.11.6.1 implementation; existing 150-ticker catalog and Subscription brand resolver are retained.
- Both columns stack on smaller viewports. No duplicate Portfolio Value/Cost Basis dashboard inside the left panel.
- Existing Add Asset, Record Trade, Update Price, and guarded Delete remain connected to the previous Investments API.

## Install in a WSL terminal, from the StalkMoney root

**Prerequisite:** StalkMoney Investments v0.11.6 has already been installed. Do not install onto the older v0.10 Investments page.

```bash
cd ~/projects/ginfinity
source .venv/bin/activate
set -e
mkdir -p ~/ginfinity-backups
BACKUP="$HOME/ginfinity-backups/investments-before-v117-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$BACKUP"
cp web/app/investments/page.tsx "$BACKUP/page.tsx"
cp web/app/investments/investments.module.css "$BACKUP/investments.module.css"
cp web/components/investment-asset-logo.tsx "$BACKUP/investment-asset-logo.tsx"
test -f web/lib/investment-brand-catalog.ts || { echo 'v0.11.6 logo catalog missing. Stop.'; exit 1; }

unzip -o /mnt/c/Users/sayed/Downloads/ginfinity-investments-compact-v117.zip -d .
python scripts/test_investments_ui_v117.py
(cd web && npx tsc --noEmit)
```

If your Next.js dev server is running, refresh http://localhost:3000/investments with Ctrl+Shift+R. Otherwise start the existing backend and frontend as usual. Do not launch duplicate servers.

## Verify in the browser

1. Portfolio Value displays its unrealized P/L underneath. Cost Basis is renamed Total Invested; no standalone Unrealized P/L card.
2. Add several holdings. My Holdings list scrolls inside the same panel without changing its height.
3. Select two different symbols. The right panel switches to the correct holding and trade history.
4. With several trades, click View All. Trade History scrolls inside the right panel and the outer dashboard doesn't expand.
5. Test Add Asset, Record Trade, Update Price, undo latest, and unpriced holdings.
6. On smaller screens the panels stack and remain usable.

**Market note:** All prices remain manual snapshots. Company logos require external image hosts; they may fall back to an initial on restrictive networks. Broker connections and live quotes are not active.

## Restore if needed

```bash
cp "$BACKUP/page.tsx" web/app/investments/page.tsx
cp "$BACKUP/investments.module.css" web/app/investments/investments.module.css
cp "$BACKUP/investment-asset-logo.tsx" web/components/investment-asset-logo.tsx
```

Do not commit until you've tested the page against your actual portfolio.
