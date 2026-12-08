"""Run from StalkMoney project root after installing v0.11.7."""
from pathlib import Path

page = Path('web/app/investments/page.tsx').read_text(encoding='utf-8')
css = Path('web/app/investments/investments.module.css').read_text(encoding='utf-8')
logo = Path('web/components/investment-asset-logo.tsx').read_text(encoding='utf-8')
unified = Path('web/lib/unified-brand.ts').read_text(encoding='utf-8')
unified_logo = Path('web/components/unified-brand-logo.tsx').read_text(encoding='utf-8')
catalog_path = Path('web/lib/investment-brand-catalog.ts')
checks = {
 'Portfolio Value includes green/red return below value': 'portfolioPercent !== null' in page and 's.returnQualifier' in page and 'signedDollars(unrealized)' in page,
 'Percentage excludes unpriced cost basis': 'asset.marked_value !== null && Number(asset.quantity) > 0' in page and 'sum + Number(asset.cost_basis)' in page,
 'Clear warning for excluded unpriced holdings': 'unpriced holding' in page and 'excluded' in page,
 'Exactly four nonduplicated summary cards': all(f'<span>{label}</span>' in page for label in ('Portfolio Value','Total Invested','Realized P/L','Holdings')) and '<span>Unrealized P/L</span>' not in page,
 'No redundant portfolio summary inside left panel': '<h2>My Holdings</h2>' in page and 'portfolioWorkspace' in page and 'Portfolio Details' not in page,
 'Two panels side by side on desktop': '.portfolioWorkspace{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))' in css,
 'Equal fixed-height panels': '.portfolioWorkspace>.panel{height:520px' in css,
 'Portfolio list independently scrollable': '.portfolioPanel .holdingsScroll{flex:1;min-height:0;max-height:none;overflow-y:auto' in css,
 'Selected holding detail on the right': 's.selectedPanel' in page and 'selected.symbol' in page and 'selected.average_cost' in page,
 'Embedded trade history within right panel': '<h2>Trade History</h2>' in page and 's.historySection' in page and 's.historyScroll' in page,
 'Trade history independently scrollable': '.historyScroll{flex:1;min-height:0;overflow-y:auto' in css,
 'Mobile panels stack': '@media(max-width:1120px){.portfolioWorkspace{grid-template-columns:minmax(0,1fr)}' in css,
 'Manual record-buy-and-sell API unchanged': 'investmentsApi.trade(' in page,
 'Manual price snapshot API unchanged': 'investmentsApi.mark(' in page,
 'Manual create-asset API unchanged': 'investmentsApi.asset(' in page,
 'History undo unchanged': 'investmentsApi.undoTrade(' in page,
 'Protected deletion unchanged': 'investmentsApi.removeAsset(' in page and 'selected.trades.length === 0' in page,
 'Data loaded from actual portfolio API': 'investmentsApi.list()' in page and 'const selected = effectiveAssets.find' in page,
 'No false live/brokerage claims': 'Brokerage linking is coming later' in page and 'does not connect a brokerage, import trades, or place orders' in page,
 'Company logos in both panels': 'InvestmentAssetLogo symbol={a.symbol}' in page and 'InvestmentAssetLogo symbol={selected.symbol}' in page,
 'Colored icon/favicons with fallback': 'cdn.simpleicons.org/' in unified and 'MULTICOLOR.has(brand.slug)' in unified and 'monogram' in unified_logo,
 'Existing catalog retained': catalog_path.is_file() and 'resolveInvestmentBrand' in unified and 'investmentIdentity' in logo,
 'Dialog forms preserved': all(f'onSubmit={{{name}}}' in page for name in ('createAsset','recordTrade','mark')),
 'No duplicate standalone trade-history panel': 's.tradeHistoryPanel' not in page and 's.detailsGrid' not in page,
}
for label, result in checks.items():
    print(f'{"PASS" if result else "FAIL"}: {label}')
if not all(checks.values()):
    raise SystemExit('v0.11.7 regression checks failed')
print(f'PASS: {len(checks)} Investments v0.11.7 regression checks')
