"""Guarded one-line AppShell breadcrumb suppression for Investments.

Keeps the user's current AppShell, authentication, theme and navigation. If the
known breadcrumb guard cannot be located, skip instead of rewriting other code.
"""
from pathlib import Path
import re

shell = Path('web/components/app-shell.tsx')
if not shell.exists():
    raise SystemExit('ERROR: Run from the StalkMoney repository root.')
src = shell.read_text(encoding='utf-8')
if 'pathname !== "/investments"' in src:
    print('PASS: Investment topbar title already hidden; no AppShell changes.')
    raise SystemExit(0)

# Prefer the known visibility guard; v0.11.5 may have already wrapped it.
lines = src.splitlines(keepends=True)
updated = False
for i, line in enumerate(lines):
    if 'pathname !== "/accounts"' in line and 'pathname !== "/transactions"' in line and 'pathname !== "/g-suite"' in line:
        part = 'pathname !== "/g-suite"'
        lines[i] = line.replace(part, part + ' && pathname !== "/investments"', 1)
        updated = True
        break
if not updated:
    # Reuse the earlier Goals-specific condition when it exists.
    for i, line in enumerate(lines):
        if 'pathname !== "/goals" && (' in line and 'breadcrumb' in line:
            lines[i] = line.replace('pathname !== "/goals" && (', 'pathname !== "/goals" && pathname !== "/investments" && (', 1)
            updated = True
            break
if not updated:
    # Older AppShell versions expose only one unguarded breadcrumb span.
    whole = ''.join(lines)
    matches = list(re.finditer(r'<span className="breadcrumb">[^\n]*</span>', whole))
    if len(matches) == 1:
        match = matches[0]
        replacement = '{pathname !== "/investments" && (' + match.group(0) + ')}'
        whole = whole[:match.start()] + replacement + whole[match.end():]
        lines = [whole]
        updated = True
if updated:
    shell.write_text(''.join(lines), encoding='utf-8')
    print('PASS: Duplicate Investments topbar title hidden; rest of AppShell retained.')
else:
    print('NOTICE: AppShell breadcrumb differs; left untouched to protect navigation.')
