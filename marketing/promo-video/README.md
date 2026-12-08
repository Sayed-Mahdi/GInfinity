# StalkMoney: product videos

> **New: the 2-minute story** (problem, every feature in action, why StalkMoney, call to action).
> See **[STORY.md](STORY.md)** for the storyboard and one-command workflow, and **[PROMPTS.md](PROMPTS.md)** for
> ready prompts to customise it with Claude Code. One-time setup of every free tool: `bash tools/setup.sh`.

## The 60-second promo

A motion-graphics video of the StalkMoney app, built with **[Remotion](https://www.remotion.dev)**:
the video is React code, so every animation is exact, repeatable and easy to change.

- **Two formats from the same code:** 16:9 (1920×1080) for YouTube, LinkedIn, X and your website, and 9:16 (1080×1920) for Instagram Reels, TikTok and Shorts.
- **12 scenes, exactly 60 seconds:** logo, the problem, Overview, bank sync, budgets and goals, subscriptions, G Suite, G AI, themes, phone, privacy, call to action.
- **Real app screenshots** in `public/shots/`. Fonts are bundled, so renders look the same on every computer and work offline.
- **Voiceover included:** a free AI voice (Kokoro, "af_heart") reads the script, timed to each scene, with word-by-word captions. You can switch it off, change the voice, or replace it with your own recording.
- **Original music and sound effects included:** the music is composed in code and timed to the scenes, and dips under the voice. Effects (whooshes, pops, typing, a riser and a final hit) land on exact frames.
- **Optional:** exact word timing with WhisperX (see `tools/README.md`).

## 1. One-time setup (WSL / Ubuntu, in VS Code's terminal)

You need Node.js 20 or newer. Check with:

```bash
node -v
```

Go to the folder and install (about 250 MB, all free):

```bash
cd ~/projects/ginfinity-v2/GInfinity/marketing/promo-video && npm install
```

Remotion downloads its own headless browser the first time you render (about 100 MB). On a fresh
WSL it also needs a few system libraries for that browser. If the first render complains about a
missing `.so` library, run:

```bash
sudo apt update && sudo apt install -y libnss3 libdbus-1-3 libatk1.0-0 libgbm-dev libasound2t64 libxrandr2 libxkbcommon-dev libxfixes3 libxcomposite1 libxdamage1 libatk-bridge2.0-0 libpango-1.0-0 libcairo2 libcups2
```

On older Ubuntu (22.04), replace `libasound2t64` with `libasound2`.

## 2. Preview and edit live

```bash
npm run studio
```

Open the link it prints (usually http://localhost:3000). Pick **StalkMoneyPromo** or
**StalkMoneyPromoVertical** on the left, press play, and scrub the timeline. Save any file in
`src/` and the preview updates instantly.

## 3. Render the MP4

```bash
npm run render
```

That writes `out/stalkmoney-promo.mp4` (1080p, about 3 to 8 minutes). For the vertical version:

```bash
npm run render:vertical
```

A poster image (thumbnail) for YouTube or your website:

```bash
npm run still
```

The files are in `out/`. In WSL, open that folder in Windows Explorer with `explorer.exe out`.

## 4. What to change, and where

| You want to… | Edit |
|---|---|
| Change any text, the web address or the button | `src/config.ts` |
| Add music, or turn the voice / captions on and off | `src/config.ts` (+ `tools/README.md`) |
| Change what the voice says, or pick another voice | `tools/make_voiceover.py` (see `tools/README.md`) |
| Make a scene longer or shorter | `src/timing.ts` (30 frames = 1 second) |
| Change colours or fonts | `src/theme.ts` |
| Change a scene's animation or layout | `src/scenes/<Scene>.tsx` |
| Change transitions between scenes | `src/Video.tsx` |
| Use new screenshots | replace files in `public/shots/` (same names) |

**How the motion works.** Every value is a function of the current frame:
- `spring()` (in `components/motion.ts`) gives the soft, slightly bouncy entrances;
- `interpolate()` with a custom ease drives the slow camera moves over screenshots (`Shot` in `components/Frames.tsx`);
- `@remotion/transitions` handles the scene changes (fade, slide, wipe, push-cut).

## 5. Folder map

```
src/
  config.ts        ← text, URL, music / voiceover / captions switches
  timing.ts        ← scene lengths (must total 1800 frames for 60 s)
  theme.ts         ← StalkMoney colours and fonts
  Video.tsx        ← scene order, transitions, audio, captions
  Root.tsx         ← the two video formats
  components/      ← background, logo, animated text, browser and phone frames, callouts, captions
  scenes/          ← one file per scene
public/
  shots/           ← app screenshots (desktop 1600×1000 @2x, phone 390×844 @2x)
  logos/           ← Netflix, Spotify, iCloud marks (Simple Icons, CC0)
  fonts/           ← Inter + Instrument Serif (Open Font License)
  audio/           ← voiceover.wav (AI voice); put music.mp3 here
  captions.json    ← word timings for the captions
voiceover/script.md  ← 60-second voiceover, timed to the scenes
tools/             ← AI voice generator (Kokoro), WhisperX → captions converter, music how-to
```

## License notes
- **Remotion** is free for individuals and companies with up to 3 employees. A larger company needs a Remotion company license: https://www.remotion.dev/license
- **Fonts** (OFL) and **icons** (lucide, ISC; Simple Icons, CC0) are free to use.
- Netflix, Spotify and iCloud logos are shown only to illustrate subscriptions the app detects; they belong to their owners.
- **Music:** only use tracks whose license allows advertising use (see `tools/README.md`).

## Before you publish
The screenshots use a test account and say "Local development". Retake them from the live app
once it's online (see `tools/README.md` section 4), and make sure every claim still matches what the
beta actually does. For example, bank linking is limited during the beta (Plaid Trial, 10 connections).
