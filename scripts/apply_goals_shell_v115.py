"""Minimal, guarded AppShell clean-up for v0.11.5.

Does not replace AppShell or alter user authentication, navigation, or theme.
Removes the global transaction search (requested by user) and duplicate Goals breadcrumb.
If code differs from expected shape, skip rather than risking overwrite.
"""
from pathlib import Path
import re

shell = Path('web/components/app-shell.tsx')
if not shell.exists():
    raise SystemExit('ERROR: Run from StalkMoney repository root.')
source = shell.read_text(encoding='utf-8')
text = source

# Topbar search is not relevant to planning pages or the user's preferred layout.
pattern = r'\{!isFinancialIntelligence\s*&&\s*\(\s*<form\s+className="global-search".*?</form>\s*\)\}'
text, removed = re.subn(pattern, '', text, count=1, flags=re.DOTALL)
if removed:
    text = text.replace('  const [search, setSearch] = useState("");\n', '', 1)
    text, method_removed = re.subn(
        r'\n  function searchSubmit\(event: FormEvent\) \{\n\s*event\.preventDefault\(\);\n\s*if \(search\.trim\(\)\) router\.push\(`/transactions\?q=\$\{encodeURIComponent\(search\.trim\(\)\)\}`\);\n  \}\n',
        '\n', text, count=1)
    if method_removed and 'FormEvent' not in text.replace('FormEvent, ', '', 1):
        text = text.replace('FormEvent, ', '', 1)
    # Search imported from lucide-react is no longer needed unless used elsewhere.
    if re.search(r'\bSearch\b', text) and len(re.findall(r'\bSearch\b', text)) == 1:
        text = text.replace('Search, ', '', 1)
    print('PASS: Global topbar transaction search removed.')
else:
    if 'global-search' not in text:
        print('PASS: Global topbar search already absent.')
    else:
        print('NOTICE: Global search differs from known markup; AppShell search left unchanged.')

# The user wants a single Goals heading, not a duplicate topbar breadcrumb.
known_guard = 'pathname !== "/accounts" && pathname !== "/transactions" && pathname !== "/g-suite"'
if 'pathname !== "/goals"' in text:
    print('PASS: Duplicate Goals breadcrumb already hidden.')
elif known_guard in text:
    # Append to existing guard without touching other route behavior.
    old_line = next((line for line in text.splitlines() if known_guard in line), '')
    if old_line:
        text = text.replace(old_line, old_line.replace(known_guard,known_guard+' && pathname !== "/goals"'), 1)
        print('PASS: Duplicate Goals breadcrumb hidden.')
else:
    # Earlier AppShell builds render the breadcrumb directly without a guard.
    breadcrumb = r'<span className="breadcrumb">[^\n]*</span>'
    matches = list(re.finditer(breadcrumb, text))
    if len(matches) == 1 and 'pathname !== "/goals"' not in text:
        match = matches[0]
        text = text[:match.start()] + '{pathname !== "/goals" && (' + match.group(0) + ')}' + text[match.end():]
        print('PASS: Duplicate Goals breadcrumb hidden (earlier AppShell).')
    else:
        print('NOTICE: Topbar breadcrumb differs; left unchanged to protect your AppShell.')

if text != source:
    backup = shell.with_name('app-shell.tsx.before-goals-v115.bak')
    if not backup.exists():
        backup.write_text(source, encoding='utf-8')
    shell.write_text(text, encoding='utf-8')
    print('PASS: AppShell saved; one-time backup created.')
else:
    print('PASS: No AppShell changes needed.')
