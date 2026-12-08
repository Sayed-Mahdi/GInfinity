# StalkMoney v0.9.1 — G Split navigation fix

This **two-file overlay** fixes G Split's integration with the existing G Suite home page. It does not change any database tables, APIs, G AI, Voice Mode, or the black-and-silver layout.

- **G Suite home:** Split Bills now points to `/g-suite/split` and shows **Available / Open tool**.
- **Main sidebar:** removes the redundant indented Split Bills link. G Suite remains highlighted while viewing `/g-suite/split`.
- **Card counts:** automatically update from **3 available / 3 coming soon** to **4 available / 2 coming soon**.
- **No migration or server restart:** Next.js development mode should refresh automatically. Check `npx tsc --noEmit` under `web`.

## Install (WSL terminal)

First download this ZIP to Windows Downloads.

```bash
cd ~/projects/ginfinity
ZIP=$(find /mnt/c/Users/sayed/Downloads -maxdepth 1 -type f -iname 'ginfinity-g-split-navigation-fix-v091*.zip' -print -quit)
if [ -n "$ZIP" ]; then
  unzip -o "$ZIP" -d .
  echo 'G SPLIT NAVIGATION FIX INSTALLED'
else
  echo 'DOWNLOAD THE ZIP FIRST'
fi

cd web
npx tsc --noEmit
```

Open `http://127.0.0.1:3000/g-suite`, refresh the page with `Ctrl+Shift+R`, and click **Split Bills**. If the Next.js dev server is already running, do not start another one.
