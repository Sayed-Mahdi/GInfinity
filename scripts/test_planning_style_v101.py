"""GInfinity v0.10.1 planning-style integrity check (stdlib only)."""
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
css_file = ROOT / 'web/app/planning.module.css'
css = css_file.read_text(encoding='utf-8')
routes = ('budgets', 'goals', 'investments')
used = set()
for route in routes:
    page = (ROOT / f'web/app/{route}/page.tsx').read_text(encoding='utf-8')
    used |= set(re.findall(r'\bstyles\.([A-Za-z_][A-Za-z_0-9]*)', page))
classes = set(re.findall(r'\.([A-Za-z_][A-Za-z0-9_]*)\b', css))
missing = sorted(used - classes)
assert not missing, f'Planning stylesheet is missing CSS Module classes: {missing}'
assert all(name in css for name in ('--surface', '--border', '--accent', '--text', '--positive', '--negative')), 'Theme tokens missing'
assert ':global(:root[data-theme="light"])' in css, 'Light mode styles missing'
assert 'position: fixed;' in css and 'max-height:' in css, 'Scrollable modal styles missing'
assert 'text-align: left;' in css, 'Selected list rows should be left-aligned'
assert '@media (max-width:' in css, 'Responsive rules missing'
assert 'container-type:' not in css and 'container: planning' not in css, 'Fixed dialog may be broken by CSS containment'
print(f'PASS: {len(used)} shared planning styles; all three pages, light/dark tokens, responsive layouts, selected rows, dialogs')
