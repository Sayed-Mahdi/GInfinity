# StalkMoney Investments v0.11.6.1 — Branded Logos + Two-Column Details

Target: v0.11.6 Investments Portfolio already installed. This is a **frontend-only patch**: no API, database migration, live prices, or brokerage changes.

### Install (WSL, from project root)

```bash
cd ~/projects/ginfinity
source .venv/bin/activate
mkdir -p ~/ginfinity-backups
BACKUP="$HOME/ginfinity-backups/investments-before-v1161-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$BACKUP"
cp web/app/investments/page.tsx "$BACKUP/page.tsx"
cp web/app/investments/investments.module.css "$BACKUP/investments.module.css"
cp web/components/investment-asset-logo.tsx "$BACKUP/investment-asset-logo.tsx"
unzip -o /mnt/c/Users/sayed/Downloads/ginfinity-investments-layout-logos-v1161.zip -d .
python scripts/test_investments_layout_v1161.py
(cd web && npx tsc --noEmit)
```

Refresh `http://localhost:3000/investments` using Ctrl+Shift+R. If the dev server is already active, do not start another one.

### What changed
- Real brand-color SVG marks (NVIDIA green rather than forced white) from the existing Simple Icons CDN; multi-color brands use favicon first.
- The existing Google favicon fallback plus an additional fallback and initial tile for unknown/unreachable sources.
- Holding Details and Trade History appear side by side on sufficiently wide screens, and stack vertically on narrower widths (<=1150px).
- Trade history scrolls inside its card when many records exist.
- Existing portfolio calculations, manually recorded trades, price snapshots, and logo catalog (150 ticker mappings) are unchanged.

### Note
Company logo images load from third-party public image hosts. They require internet access and may be blocked by networks; there is an initial-letter fallback. This patch does not bundle trademark assets. For guaranteed offline logo display, we would need a separate local asset pack with the appropriate rights.

### Restore
```bash
cp "$BACKUP/page.tsx" web/app/investments/page.tsx
cp "$BACKUP/investments.module.css" web/app/investments/investments.module.css
cp "$BACKUP/investment-asset-logo.tsx" web/components/investment-asset-logo.tsx
```
