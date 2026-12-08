# StalkMoney v0.11.1 — Subscription Brand Logos

Visual-only update for StalkMoney **v0.11.0 Subscriptions**.

## What's in the patch

- Real recognizable brand logos for subscriptions in both **transaction-detected** and **manually entered** lists.
- A curated lookup for **360 service brands and 689 normalized aliases**, including billing descriptors such as `APPLE.COM/BILL`, `Netflix Premium`, `Spotify USA`, `CHATGPT Plus`, etc.
- Automatic attempts for additional brand names supported by [Simple Icons](https://simpleicons.org/) (over 3,400 brands). Icons that are unavailable fall back gracefully to a letter; not every subscription merchant has an obtainable logo.
- A fallback to the company's website favicon for mapped domains.
- No edits to subscription data, database, subscription detection, calculation rules, or bank connectivity.

## Privacy, availability, and trademarks

Logo images are loaded on demand from `cdn.simpleicons.org` and, when needed, Google's public favicon service. Because the browser contacts those domains, they can receive the user's IP address and requested brand/domain, but `referrerPolicy="no-referrer"` avoids sending the StalkMoney page URL. No bank tokens, balances, amounts, or account identifiers are included in those requests. For a production financial application, prefer self-hosting or server-side caching approved logos after a privacy/legal review.

Brand artwork and names may be trademarks of their respective owners. Simple Icons' artwork is made available under its terms; trademark rights and brand guidelines still apply.

## Install

1. Keep your current version protected. In WSL, from `~/projects/ginfinity`, copy the current `web/app/subscriptions/page.tsx` and `web/app/subscriptions/subscriptions.module.css` files to a backup directory. (Your latest Git tag is also safe.)
2. Download the ZIP into Windows Downloads and unzip to `~/projects/ginfinity`, replacing only the specified files.
3. Run:

```bash
cd ~/projects/ginfinity
source .venv/bin/activate
python scripts/test_subscription_brand_logos_v111.py
cd web
npx tsc --noEmit
```

4. If Next.js is already running, refresh `http://localhost:3000/subscriptions` (Ctrl+Shift+R); otherwise run `npm run dev` in the `web` directory first. Icons require a connection to the external icon CDN during local testing.
5. Inspect Netflix, Spotify, Apple Services and a manual unfamiliar entry. Recognized services should display logos, while an unrecognized merchant should retain its initial as a fallback.

No backend restart or Alembic migration is needed for this update.

## Files

- `web/lib/subscription-brand-catalog.ts` — curated known brands and general resolver
- `web/components/subscription-brand-logo.tsx` — lazy loaded logo/fallback visual
- `web/app/subscriptions/page.tsx` — displays logo for both row types
- `web/app/subscriptions/subscriptions.module.css` — matching tile styling
- `scripts/test_subscription_brand_logos_v111.py` — static and execution checks

## Recover

Restore the backed-up `page.tsx` and `subscriptions.module.css` files, then remove `web/lib/subscription-brand-catalog.ts` and `web/components/subscription-brand-logo.tsx` if desired. This update has no database data to roll back.
