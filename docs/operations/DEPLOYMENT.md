# Deploying StalkMoney

What the app needs to run as a public service. Local development needs none of this; the defaults
below keep working on your machine.

## 1. Environment variables

### Backend (FastAPI)

| Variable | Required in production | Purpose |
|---|---|---|
| `GINFINITY_ENV=production` | yes | Turns on the startup safety check: the server **refuses to start** and lists every missing or unsafe setting below |
| `DATABASE_URL` | yes | `postgresql://user:password@host:5432/dbname` of your managed PostgreSQL. (Development falls back to `POSTGRES_PASSWORD` on `127.0.0.1`; `POSTGRES_HOST/PORT/DB/USER` override the parts.) |
| `CLERK_ALLOWED_ORIGINS` | yes | Your web address(es), comma-separated, `https://` only, e.g. `https://app.example.com` |
| `CLERK_SECRET_KEY` | yes | Production key `sk_live_...` |
| `CLERK_ISSUER` or `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | yes | Production Clerk instance (`https://clerk.example.com` or `pk_live_...`) |
| `GINFINITY_TRUSTED_PROXY_HOPS` | usually `1` | How many reverse proxies sit in front of the API, so rate limits see the real client IP from `X-Forwarded-For`. Leave `0` if the API is reached directly |
| `GINFINITY_ALERT_WEBHOOK_URL` | recommended | `https://` webhook (Slack, Discord, …) that is told when a **new** backend error appears or a resolved one returns |
| `GINFINITY_OWNER_CLERK_IDS` | yes | Your Clerk user ID(s), comma-separated: the platform owner(s) |
| `GINFINITY_ADMIN_CLERK_IDS`, `GINFINITY_DEVELOPER_CLERK_IDS` | optional | Extra staff via environment (staff can also be granted roles in the console) |
| `GINFINITY_API_DOCS` | no | `true` re-enables `/docs` in production (off by default) |
| `GINFINITY_RATE_LIMIT_IP_PER_MIN` / `_USER_PER_MIN` / `_HEAVY_PER_MIN` / `_STAFF_WRITES_PER_MIN` | no | Defaults 300 / 180 / 12 / 30 requests per minute |
| `GINFINITY_MAX_REQUEST_BYTES` | no | Request-size cap, default 12 MB |
| Plaid, Finnhub, ScribeUp keys | as needed | Unchanged; Plaid stays **sandbox-only** in this release |

### Web app (Next.js)

| Variable | Purpose |
|---|---|
| `GINFINITY_API_ORIGIN` | Where `/api/*` is forwarded, e.g. `https://api.example.com` (default `http://127.0.0.1:8003`) |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | Production Clerk keys |
| `GINFINITY_CLERK_FRONTEND_API` | Your Clerk Frontend API URL, e.g. `https://clerk.example.com` (used by the content policy) |

Keep every secret in your host's secret settings, never in the repository.

## 2. Order of operations

1. Create the managed PostgreSQL database with automated backups / point-in-time recovery
   (see `BACKUP_AND_RESTORE.md`).
2. Run migrations once against it: `DATABASE_URL=... alembic upgrade head`.
3. Deploy the backend with the variables above; the startup check must pass.
4. Deploy the web app with `GINFINITY_API_ORIGIN` pointing at the backend.
5. Set `GINFINITY_OWNER_CLERK_IDS`, sign in, and open `/admin` and `/developer` to confirm access.
6. Run the restore drill (`scripts/ops/restore_drill.py`) against the production database before
   inviting users.

## 3. Reverse proxy / CDN

* **HTTPS only.** Redirect HTTP to HTTPS. The web app sends `Strict-Transport-Security` in production.
* **Body size:** cap request bodies at about **12 MB** (e.g. nginx `client_max_body_size 12m`) so
  oversized uploads are refused before reaching the app.
* **Rate limits:** the app limits per IP and per signed-in user, but its counters are **per
  process**. With more than one worker or server, also set a per-IP limit at the proxy/CDN
  (for example 300 requests/minute) and keep `GINFINITY_TRUSTED_PROXY_HOPS` accurate.
* **Logging:** don't log query strings (some API calls carry amounts or search terms in the URL).

## 4. Security headers

Sent on every page: `Content-Security-Policy: frame-ancestors 'none'; base-uri 'self'; object-src 'none'`,
`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`.
In production also `Strict-Transport-Security` and a **report-only** full content policy.

To **enforce** the full policy: open the production site with the browser console, sign in, and use
every page. If no `Content-Security-Policy-Report-Only` violations appear, rename the
`Content-Security-Policy-Report-Only` header in `web/next.config.ts` to `Content-Security-Policy`
(merging it with the existing one) and redeploy.

## 5. Production checklist

- [ ] `GINFINITY_ENV=production` and the backend starts (the startup check passed)
- [ ] Migrations at head (`alembic current` = latest revision)
- [ ] Production Clerk instance; MFA required for staff accounts in Clerk
- [ ] `GINFINITY_ALERT_WEBHOOK_URL` set and a test alert received
- [ ] Proxy body-size limit and per-IP rate limit configured
- [ ] Automated backups on, and a restore drill passed (`BACKUP_AND_RESTORE.md`)
- [ ] Privacy policy, terms and a "not financial advice" notice published
- [ ] `/docs` returns 404; response headers present (`curl -I https://app.example.com`)
