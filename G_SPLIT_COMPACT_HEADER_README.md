# StalkMoney G Split — Compact Header Fix (v0.9.1)

This update **removes the oversized “Every bill, beautifully split” banner** and its decorative division glyph. It replaces them with a small **Split Bills** heading and the same working **New group** and **Add expense** actions, aligned in a compact row. No backend, database, API, app-shell, sidebar, G Suite home page, or voice files are touched.

## Install in your WSL terminal

Download `ginfinity-g-split-compact-header-v091.zip` to your Windows Downloads folder. Then:

```bash
cd ~/projects/ginfinity
ZIP=$(find /mnt/c/Users/sayed/Downloads -maxdepth 1 -type f -iname 'ginfinity-g-split-compact-header-v091*.zip' -print -quit)
if [ -n "$ZIP" ]; then
  unzip -o "$ZIP" -d .
  echo 'COMPACT G SPLIT HEADER INSTALLED'
else
  echo 'ZIP NOT FOUND; DOWNLOAD IT FIRST'
fi
cd web
npx tsc --noEmit
```

Open `http://127.0.0.1:3000/g-suite/split` and press **Ctrl+Shift+R**. The Next.js development server can remain running; the change should hot-reload. No migration required.
