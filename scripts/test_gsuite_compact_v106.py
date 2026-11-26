"""Small regression/scope check for the GInfinity v0.10.6 G Suite UI patch.
Run from the GInfinity repository root: python scripts/test_gsuite_compact_v106.py
"""
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
PAGE = (ROOT / "web/app/g-suite/page.tsx").read_text(encoding="utf-8")
CSS = (ROOT / "web/app/g-suite/g-suite.module.css").read_text(encoding="utf-8")
SHELL = (ROOT / "web/components/app-shell.tsx").read_text(encoding="utf-8")

routes = {
    "Import Statements": "/imports",
    "Subscriptions": "/subscriptions",
    "Smart Receipts": "/g-suite/receipts",
    "Split Bills": "/g-suite/split",
    "Receipt Vault": "/g-suite/vault",
    "Reimbursements": "/g-suite/reimbursements",
}
for label, route in routes.items():
    assert re.search(r'\{ name: "' + re.escape(label) + r'", href: "' + re.escape(route) + r'"', PAGE), (label, route)
assert PAGE.count('href: "') == 6, "G Suite must show the six original destinations, not sidebar pages"
assert 'TOOLS.map(tool => <FeatureCard key={tool.href} tool={tool} />)' in PAGE
assert 'aria-label={`Open ${tool.name}`}' in PAGE
assert 'aria-label="G Suite tools"' in PAGE
assert '<h1>G Suite</h1>' in PAGE
assert 'aria-hidden="true">∞</span>' in PAGE
for text in ['Your essential financial tools', '6 tools available', 'on the horizon', 'Made for your money.', 'EXPLORE THE SUITE', 'cardDescription', 'cardDetail', 'Available', 'Coming soon']:
    assert text not in PAGE, f"Old marketing/badge text still present: {text}"
assert 'pathname !== "/g-suite" && <span className="breadcrumb">' in SHELL, "Top bar still duplicates G Suite heading"
assert 'pathname !== "/accounts" && pathname !== "/transactions"' in SHELL, "Other compact headings regressed"
for token in ['.suite', '.header', '.watermark', '.cards', '.card', '.iconWrap', '.cardTitle', '.cardFooter', 'var(--surface)', 'data-theme="light"', 'max-width: 1100px', 'max-width: 690px', 'prefers-reduced-motion']:
    assert token in CSS, f"Missing CSS element: {token}"

# CSS syntax parsing when available; no installation or network needed.
try:
    import tinycss2
except ImportError:
    assert CSS.count('{') == CSS.count('}'), "CSS has unmatched braces"
else:
    rules = tinycss2.parse_stylesheet(CSS, skip_whitespace=True, skip_comments=True)
    errors = [r for r in rules if r.type == 'error']
    assert not errors, f"CSS parse errors: {errors}"

print('PASS: six G Suite routes, compact single heading, watermark, two-row cards, dark/light and mobile CSS, topbar preservation')
