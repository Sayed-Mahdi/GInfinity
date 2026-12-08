# StalkMoney v0.3 — Apple-inspired Silver UI

A new **Next.js** frontend for your **existing** StalkMoney v0.2 FastAPI + PostgreSQL app.

## What changes

- Adds a NEW `web/` folder to your StalkMoney project. It does **not** overwrite `backend/`, `frontend/`, Docker, or PostgreSQL.
- New minimalist black/silver **dark mode** and light gray/white **light mode**.
- Persistent toggle in top-right corner (also in Settings).
- Fixed desktop sidebar + responsive mobile navigation.
- Real API-backed Overview, Accounts & Transfers, Transactions, Analytics screens.
- Budgets, Goals, Investments, and G AI navigation are explicitly **coming soon**, not fake functionality.

## Install (Ubuntu / WSL 2)

Prerequisites: Your existing `~/projects/ginfinity` project with v0.2, Docker PostgreSQL running, FastAPI running locally on **port 8002**, Node.js >= 20 and npm installed in **Ubuntu** (Windows Node alone does not count).

1. Optional: back up and commit your current code before installation.
2. Download ZIP to your Windows Downloads folder and run inside your **Ubuntu terminal**:

```bash
cd ~/projects/ginfinity
unzip -o /mnt/c/Users/sayed/Downloads/GInfinity_v0.3_Silver_UI.zip -d .
```

This ZIP contains `web/` and this README (no database migrations).

3. Install packages (Ubuntu terminal):

```bash
node --version
npm --version
cd ~/projects/ginfinity/web
npm install
```

4. Keep FastAPI running in one Ubuntu terminal (PostgreSQL Docker up):

```bash
cd ~/projects/ginfinity
source .venv/bin/activate
python -m uvicorn backend.postgres_app:app --reload --host 127.0.0.1 --port 8002
```

If 8002 is already in use, it may be the existing running FastAPI process. Do not launch a second copy. Open `http://127.0.0.1:8002/docs` to verify.

5. Start the UI in another Ubuntu terminal:

```bash
cd ~/projects/ginfinity/web
npm run dev
```

Open **http://127.0.0.1:3000** manually in Chrome.

### How the API connection works

Next.js proxies requests from its own `/api/...` URLs to `http://127.0.0.1:8002/api/...` using `web/next.config.ts`. This avoids CORS changes and keeps the backend unchanged.

### Theme

Click the sun / moon icon in the top-right corner. Your browser saves `ginfinity-theme` locally and keeps the same choice after a refresh. In Settings there is an additional visual theme selector.

### Keep this secure

This is strictly a **local single-user development prototype**. There is no authentication or authorization. **Do not** expose port 3000 or 8002 publicly or use genuine sensitive records. `npm run dev` binds to 127.0.0.1 to minimize exposure; production deployment requires a separate security effort.

### Data limitations

- Transactions API returns at most 100 rows for a month; search only filters the loaded rows. There is no pagination yet.
- USD-only account model; all monetary values displayed in USD for prototyping.
- 'Tracked account balances' is NOT net worth, and existing unassigned legacy transactions do not change account balances.
- Overdraft protection is only a UI guard when using the transfer form; backend needs a real rule later.
- No goals, investments, budgets, AI assistant, authentication, or bank integrations have been built yet.

### Existing UI still available

Your original dashboard remains at `http://127.0.0.1:8002/transactions-ui`.

### Diagnostics

```bash
cd ~/projects/ginfinity/web
npm run typecheck
npm run build
```

If the UI says it cannot connect to StalkMoney, check that the FastAPI server is running on port 8002. If `npm` isn't found inside Ubuntu, install a supported Node.js version in Ubuntu and retry; don't run Node from Windows PowerShell against a WSL UNC path.
