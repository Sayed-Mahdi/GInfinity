"""StalkMoney planning-style integrity check (stdlib only).

Originally (v0.10.1) Budgets, Goals and Investments shared web/app/planning.module.css.
Each page now imports its own CSS Module, so this checks that every class a page
references exists in the stylesheet that page actually imports. A missing class
compiles fine but renders unstyled, which is why this check exists.
"""
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
total = 0
for route in ('budgets', 'goals', 'investments'):
    page = (ROOT / f'web/app/{route}/page.tsx').read_text(encoding='utf-8')
    found = re.search(r'import (\w+) from "\./([\w.-]+\.module\.css)"', page)
    assert found, f'{route}: page does not import a local CSS Module'
    var, module = found.groups()
    css = re.sub(r'/\*.*?\*/', '', (ROOT / f'web/app/{route}/{module}').read_text(encoding='utf-8'), flags=re.S)
    used = set(re.findall(rf'\b{var}\.([A-Za-z_]\w*)', page)) | set(re.findall(rf'\b{var}\[["\'](\w+)["\']\]', page))
    defined = set(re.findall(r'\.([A-Za-z_][\w-]*)', css))
    missing = sorted(used - defined)
    assert not missing, f'{route}: {module} is missing CSS Module classes: {missing}'
    assert 'var(--surface' in css and 'var(--text' in css, f'{route}: theme tokens missing'
    # Light mode works either through explicit overrides or by using only theme variables (no hex colors).
    assert 'data-theme="light"' in css or not re.search(r'#[0-9a-fA-F]{3,8}\b', css), f'{route}: hard-coded colors without light mode styles'
    assert '@media' in css, f'{route}: responsive rules missing'
    total += len(used)
print(f'PASS: {total} CSS Module classes resolved across Budgets, Goals and Investments; theme tokens, light mode and responsive rules present')
