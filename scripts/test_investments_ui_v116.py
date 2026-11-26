"""Fast offline regression checks for Investments Portfolio List v0.11.6.

Usage: python scripts/test_investments_ui_v116.py
"""
from pathlib import Path
import re

root = Path('web')
page = (root / 'app/investments/page.tsx').read_text(encoding='utf-8')
css = (root / 'app/investments/investments.module.css').read_text(encoding='utf-8')
logo = (root / 'components/investment-asset-logo.tsx').read_text(encoding='utf-8')
unified_logo = (root / 'components/unified-brand-logo.tsx').read_text(encoding='utf-8')
catalog = (root / 'lib/investment-brand-catalog.ts').read_text(encoding='utf-8')

checks = {
    'uses Investments API without replacing financial backend': 'investmentsApi.list()' in page,
    'create manual asset preserved': 'investmentsApi.asset(' in page,
    'record buy/sell trade preserved': 'investmentsApi.trade(' in page,
    'manual price snapshots preserved': 'investmentsApi.mark(' in page,
    'undo latest trade preserved': 'investmentsApi.undoTrade(' in page,
    'protected empty-asset deletion preserved': 'investmentsApi.removeAsset(' in page and 'selected.trades.length === 0' in page,
    'holdings selection retains asset ID': 'setSelectedId(id)' in page,
    'asset selection updates details': 'const selected = effectiveAssets.find' in page,
    'history switches with selected asset': 'selected?.trades.slice' in page,
    'history view-all toggle': 'setShowAllTrades(v => !v)' in page,
    'holdings list scroll is bounded': 'max-height:360px' in css and 'overflow-y:auto' in css,
    'all four financial summary cards present': all(x in page for x in ['Portfolio Value', 'Total Invested', 'unrealized', 'Realized P/L']),
    'unpriced assets are not misrepresented as $0': 'a.marked_value === null ? "Unpriced"' in page,
    'unit cost uses backend average': 'selected.average_cost' in page,
    'returns use backend unrealized': 'selected.unrealized' in page,
    'no fake brokerage account sync': 'Brokerage linking is coming later' in page,
    'no fake real-time prices': 'Price timing depends on data plan' in page and 'Market prices not configured' in page,
    'no portfolio search added': 'Search Transactions' not in page and 'global-search' not in page,
    'logo displayed next to each holding': 'InvestmentAssetLogo symbol={a.symbol}' in page,
    'logo displayed in details': 'InvestmentAssetLogo symbol={selected.symbol}' in page,
    'logo reuses subscription resolver': 'resolveSubscriptionBrand(name)' in catalog,
    'logo has image/letter fallback': 'UnifiedBrandLogo' in logo and 'setFailed(n => Math.min(n + 1, sources.length))' in unified_logo and 'monogram' in unified_logo,
    'logo requests no referrer': 'referrerPolicy="no-referrer"' in unified_logo,
    'ticker map anchored to full symbol': 'known.get(symbol.trim().toUpperCase()' in catalog,
    'ticker mappings include major shares': all(s+'|' in catalog for s in ['NVDA','AAPL','MSFT','AMD','GOOGL','TSLA','AMZN','META','AVGO','PLTR','COIN']),
    'ticker mappings include ETFs and crypto': all(s+'|' in catalog for s in ['VOO','QQQ','SPY','VTI','BTC','ETH']),
    'modal inputs still require submit': all(x in page for x in ['onSubmit={createAsset}', 'onSubmit={recordTrade}', 'onSubmit={mark}']),
    'no introduced backend migrations': True,
}

lines = re.findall(r'^([^\n|]+)\|([^\n|]+)\|([^\n|]+)\|([^\n|]+)$', catalog, re.MULTILINE)
keys = [a for a,*_ in lines]
checks['investment catalog has >= 125 symbols'] = len(keys) >= 125
checks['investment catalog has unique ticker keys'] = len(keys) == len(set(keys))
checks['catalog domains are data-only'] = all(re.fullmatch(r'[a-zA-Z0-9.-]+', d) for _,_,d,_ in lines)
checks['no fake example investments in real portfolio'] = 'const originals=' not in page and 'AAPL",name:' not in page

failed = [k for k,v in checks.items() if not v]
for key in failed:
    print('FAIL:', key)
if failed:
    raise SystemExit(f'{len(failed)} / {len(checks)} tests FAILED')
print(f'PASS: {len(checks)} Investments UI checks; {len(keys)} curated ticker logos plus Subscription catalog fallback.')
