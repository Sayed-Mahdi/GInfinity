"""Structure/safety checks. Run from the user's StalkMoney project root."""
from pathlib import Path

page = Path('web/app/investments/page.tsx').read_text()
css = Path('web/app/investments/investments.module.css').read_text()
api = Path('backend/market_prices_api.py').read_text()
app = Path('backend/postgres_app.py').read_text()
service = Path('web/lib/market-prices-api.ts').read_text()
checks = {
    'Trade ledger never overwritten by market quotes': 'db.commit(' not in api and 'select(InvestmentTrade)' not in api,
    'Market data authenticated and scoped to user': 'user: CurrentUser' in api and 'InvestmentAsset.user_id == user.id' in api,
    'Backend provider secret': 'os.environ.get("FINNHUB_API_KEY"' in api and 'FINNHUB_API_KEY' not in page,
    'API registered exactly once': app.count('app.include_router(market_prices_router)') == 1,
    'No uncontrolled symbol URLs': '_SYMBOL.fullmatch' in api and 'urlencode({' in api,
    'Server price cache and provider budget': '_TTL' in api and '_MAX_CALLS_PER_MIN' in api and '_cached_quote' in api,
    'Clear price age and source': 'quoted_at' in page and 'retrieved_at' in page and 'Finnhub quote as of' in page,
    'No missing quote fake price': 'q.status === "ok"' in page and 'marked_value === null' in page,
    'Manual snapshot fallback preserved': 'investmentsApi.mark(' in page and 'data?.assets.find(item => item.id === asset.id)?.marked_price' in page,
    'Keep manual cost and trades unchanged': 'const realized = Number(data?.summary.realized' in page and 'const cost = Number(data?.summary.open_cost_basis' in page,
    'Uses authenticated API request': 'request<MarketPriceListing>' in service,
    'Regular quote polling with cleanup': 'window.setInterval' in page and 'window.clearInterval' in page,
    'Manual-only view toggle': 'setAutomatic' in page and 'Manual prices only' in page,
    'Trading forms retained': all(f'onSubmit={{{name}}}' in page for name in ('recordTrade','mark','createAsset')),
    'Trade history and fixed panels preserved': 's.historyScroll' in page and '.portfolioWorkspace>.panel{height:520px' in css,
    'Four summary cards preserved': all(f'<span>{name}</span>' in page for name in ('Portfolio Value','Total Invested','Realized P/L','Holdings')),
    'No browser-side provider secret': 'finnhub.io' not in page and 'finnhub.io' not in service,
    'No DB migrations required': 'alembic' not in api,
}
for title, success in checks.items():
    print(('PASS' if success else 'FAIL') + ': ' + title)
if not all(checks.values()):
    raise SystemExit('FAIL: market integration structural tests')
print(f'PASS: {len(checks)} frontend/backend safety checks')
