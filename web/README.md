# StalkMoney Web — v0.3 Silver UI

Next.js + React + TypeScript frontend for the local StalkMoney FastAPI v0.2 backend.

Start backend on `127.0.0.1:8002`, then:

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:3001` (the backend only accepts sign-ins from the addresses in `CLERK_ALLOWED_ORIGINS`; locally that is port 3001).

Use the sun/moon button to toggle themes. Backend routes are proxied by `next.config.ts` to FastAPI. No production auth is included.

For full setup instructions, see `../README_INSTALL.md`.
