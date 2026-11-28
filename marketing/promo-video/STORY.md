# GInfinity Story: the 2-minute video

**Problem → solution → every feature in action → why GInfinity → call to action.**
Compositions: `GInfinityStory` (16:9), `GInfinityStoryVertical` (9:16), `GInfinityStory4K` (3840×2160).

## Quick start (all in VS Code's terminal, from `marketing/promo-video`)

One-time setup: installs ffmpeg, the Node packages, Playwright, the Kokoro AI voice and the audio libraries. About 10 minutes.

```bash
bash tools/setup.sh
```

Optional: fresh screenshots from your own running app. It opens a browser; sign in, then press Enter in the terminal.

```bash
npm run capture
```

Generate the voice, captions, music and sound effects for both videos:

```bash
source ~/ginfinity-video-venv/bin/activate && bash tools/make_all.sh
```

Preview and edit live. Open http://localhost:3000 and choose **GInfinityStory**:

```bash
npm run studio
```

Render the 2-minute MP4 to `out/ginfinity-story.mp4`, then master the loudness for YouTube and Instagram (`out/ginfinity-story-master.mp4`):

```bash
npm run render:story && npm run master
```

Other outputs:

| Command | You get |
|---|---|
| `npm run render:story:vertical` | 9:16 for Reels, TikTok, Shorts |
| `npm run render:story:4k` | 4K master for YouTube |
| `npm run render:story:prores` | ProRes 4444 `.mov` for DaVinci Resolve or Premiere |
| `npm run still:story` | Thumbnail or poster image |

**For the final export**, set `story.motionBlur: true` in `src/config.ts`. This adds cinematic motion blur, and rendering is about 6 times slower.

## Storyboard (2:00 at 30 fps)

| Time | Scene | What happens on screen | Voice |
|---|---|---|---|
| 0:00 | Cold open | "Your money is *everywhere.*" | Your money is everywhere. |
| 0:04 | Chaos | 14 notifications pile up (renewals, "who paid for dinner??", lost warranty, overspent). The camera shakes, then glitch, then black. | A bank app here… who paid for dinner. |
| 0:12 | Reveal | Light rings, the ∞ draws, logo and tagline | Meet GInfinity… |
| 0:16 | Overview | Dashboard swings in; balance cards count up | Every account, balance and transaction… |
| 0:23 | Connect bank | Cursor searches "Chase" and clicks, a secure connect spinner, transactions drop in with **Refund**, **Not counted · transfer** and **Pending** tags | Connect your bank once… |
| 0:31 | Import statement | A CSV is dragged and dropped, rows preview, 2 flagged as **duplicates**, then "Import 3 new rows" | Prefer statements?… |
| 0:37 | Budgets & goals | Bars fill, Dining turns red with "Over by $30", goal rings fill | Set budgets that warn you… |
| 0:44 | Subscriptions | Monthly charge dots line up into a pattern, three subscriptions detected, $353.64 a year, cancel steps | GInfinity finds every subscription… |
| 0:50 | **Split bills** | "Dinner at Luigi's" $120 split 3 ways, Sam and Priya each owe $40, Sam settles up | Splitting a trip or a dinner?… |
| 0:59 | **Smart receipts** | Phone camera scans a paper receipt (flash, scan line), store, date, total and category are read, then matched to the transaction | Snap a receipt… |
| 1:06 | Reimbursements | Claim stepper goes from Submitted to Paid; amount owed counts down to $0 | Track what work owes you… |
| 1:11 | Vault | 6 documents; typing "warranty" filters to the laptop warranty ("Expires in 214 days") | Keep warranties and documents safe… |
| 1:15 | Investments | NVDA line chart draws, $720, +$119.40 (+19.88%), trades | Follow your investments… |
| 1:20 | Analytics | Spending donut and monthly bars | See where your money goes… |
| 1:25 | G AI | Two questions typed; G thinks, then answers with your numbers | Got a question? Just ask G… |
| 1:32 | Themes | Cover-flow through the 4 designs | Make it yours… |
| 1:38 | Privacy | Shield and three promises | Private by design… |
| 1:42 | Why GInfinity | 9 tools tick in, then merge into "9 tools → 1 app" | Most money apps do one thing… |
| 1:50 | Montage | 9 screens cut on the beat (120 BPM = a cut every 15 frames) | (music) |
| 1:54 | Call to action | Logo, "Your money, finally in one place", **Join the free beta**, web address | GInfinity. Your money, finally in one place… |

**Music** (`make_sound.py --story`) follows the story:
1. Under the chaos: a tense A-minor drone and a ticking clock that speeds up.
2. Silence, then a bloom at the reveal.
3. The groove starts at the Overview.
4. It breaks down under G AI.
5. The beat returns at Themes, faster hi-hats come in at Why GInfinity, then a snare roll leads into the final chord.

The music dips automatically under every voice line. All sound effects are tied to exact frames in `src/story/sfx.ts`.

## Change things

| You want to… | Edit |
|---|---|
| Change what the voice says, its timing or the voice | `voiceover/story.json`, then `bash tools/make_all.sh` |
| Make a scene longer or shorter | the `scenes` lengths in `voiceover/story.json` (they must add up so the total is 3600 frames), then `make_all.sh` |
| Change a feature demo | `src/story/scenes/Features1.tsx` or `Features2.tsx` |
| Change the problem or the ending | `src/story/scenes/Act1.tsx` or `Act3.tsx` |
| Change the mock UI style (cards, cursor, charts) | `src/story/ui.tsx` |
| Change transitions | `INTO` in `src/story/StoryVideo.tsx` |
| Change the sound effects or their timing | `src/story/sfx.ts` (when) and `tools/make_sound.py` (how they sound) |
| Change text, web address, the button, volumes | `src/config.ts` |

## Free pro tools to push it further (optional)

| Tool | Use it for |
|---|---|
| **DaVinci Resolve** (free) | Colour grade the ProRes export, add film grain, final edit |
| **Audacity** (free) | Record your own voiceover, then use Noise Reduction and Compressor |
| **Pixabay Music / Sound Effects**, **Mixkit** | Free licensed tracks and SFX if you prefer a real recording; drop them in `public/audio/` |
| **YouTube Audio Library** | Music cleared for YouTube |
| **LottieFiles** (free) | Animated icons; add `@remotion/lottie` and use `<Lottie>` |
| **WhisperX** (`bash tools/setup.sh --whisperx`) | Exact word timing for captions from any voice recording (see `tools/README.md`) |

## Honesty check before publishing
- The data on screen is the test account plus illustrative demo values (for example, Sam and Priya, the receipt). That's normal for a product video, but don't present it as real customers.
- During the free beta, real bank linking is limited (Plaid Trial, 10 connections). Avoid promising more than that in captions or posts.
- Remotion is free for individuals and companies with up to 3 employees: https://www.remotion.dev/license
