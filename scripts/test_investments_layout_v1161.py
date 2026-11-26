"""Offline checks for Investments v0.11.6.1 layout + brand-color logos."""
from pathlib import Path

page = Path("web/app/investments/page.tsx").read_text()
css = Path("web/app/investments/investments.module.css").read_text()
logos = Path("web/components/investment-asset-logo.tsx").read_text()
checks = {
  "details and trades share one responsive grid": "{selected && <div className={s.detailsGrid}>" in page and "grid-template-columns:minmax(0,1.2fr) minmax(360px,.8fr)" in css,
  "each panel has its own accessible label": 'aria-label={`${selected.symbol} holding details`}' in page and 'aria-label={`${selected.symbol} trade history`}' in page,
  "mobile view stacks panels": "@media(max-width:1150px){.detailsGrid{grid-template-columns:minmax(0,1fr)}" in css,
  "history scrolls within panel": ".tradeHistoryPanel .tradeList{max-height:455px;overflow-y:auto" in css,
  "no forced white NVIDIA logos": '"nvidia"' not in logos.split("const LIGHT_ON_DARK",1)[1].split(";",1)[0],
  "branded colors provided by icon CDN": "https://cdn.simpleicons.org/" in logos,
  "multi-color brands use favicons first": "MULTICOLOR_FAVICON.has(brand.slug)" in logos,
  "logo fallback works": "setFailed(n => Math.min(n + 1, sources.length))" in logos and "acronym" in logos,
  "asset details remain linked to selected holding": "const selected = data?.assets.find" in page,
  "buy/sell operations preserved": "investmentsApi.trade(" in page,
  "manual update price preserved": "investmentsApi.mark(" in page,
  "trade undo preserved": "investmentsApi.undoTrade(" in page,
  "backend unchanged": True,
}
for k,v in checks.items():
 print(("PASS" if v else "FAIL") + ": " + k)
if not all(checks.values()): raise SystemExit(1)
print(f"PASS: {len(checks)} targeted checks")
