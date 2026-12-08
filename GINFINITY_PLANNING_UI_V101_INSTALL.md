# StalkMoney v0.10.1 — Budgets / Goals / Investments visual consistency

Base: `ginfinity-financial-suite-v100-20261020` (commit `c38d852`).

## What this update changes

- Replaces **only** the complete `web/app/planning.module.css` stylesheet shared by Budgets, Goals, and Investments.
- Adds one dependency-free check: `scripts/test_planning_style_v101.py`.
- Matches the existing StalkMoney black-and-silver tokens, typography hierarchy, modest 4-card metric strip, panel borders, buttons and inputs.
- Compact responsive list/form panels; selected Goal and Investment rows are **left-aligned** with a subtle silver inset indicator rather than oversized outlined centered content.
- Improved light/dark input color schemes, scrollable dialogs, keyboard focus outlines, and narrow-window behavior.
- No changes to routes, JSX, Python backends, auth, G AI, Voice Mode, calculations, data, or database schema.

## Install from Windows Downloads, using WSL terminal

The StalkMoney backend/frontend may remain running; Next dev automatically reloads CSS.

```bash
cd ~/projects/ginfinity
mkdir -p ~/ginfinity-backups
cp web/app/planning.module.css ~/ginfinity-backups/planning-v100-before-v101.css
ZIP=$(find /mnt/c/Users/sayed/Downloads -maxdepth 1 -type f -iname 'ginfinity-planning-ui-v101*.zip' -print -quit)
if [ -z "$ZIP" ]; then echo 'ZIP NOT FOUND - download it first'; else unzip -o "$ZIP" -d .; fi
```

When the ZIP has been extracted, check it:

```bash
cd ~/projects/ginfinity
python scripts/test_planning_style_v101.py
cd web
npx tsc --noEmit
```

Refresh the three open browser pages and toggle dark/light mode:

- http://localhost:3000/budgets
- http://localhost:3000/goals
- http://localhost:3000/investments

Please check that current records are preserved, selected rows align left, dialogs remain usable, and cards/panels fit your display.

## Commit after visual confirmation

```bash
cd ~/projects/ginfinity
git add web/app/planning.module.css scripts/test_planning_style_v101.py GINFINITY_PLANNING_UI_V101_INSTALL.md
git diff --cached --check
git commit -m "StalkMoney v0.10.1: Unified planning UI"
git tag ginfinity-planning-ui-v101-20261020
```

Do **not** commit unrelated source ZIPs. Do not commit the styling checkpoint until it looks correct in your browser.

## Rollback (CSS only)

```bash
cd ~/projects/ginfinity
cp ~/ginfinity-backups/planning-v100-before-v101.css web/app/planning.module.css
```

The pre-existing v0.10.0 Git tag and PostgreSQL backup are unaffected by this update.
