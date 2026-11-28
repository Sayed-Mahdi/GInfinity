# GInfinity Story: the 2-minute video

**Hook → problem → turn → 8 chapters, each showing a feature working → proof → call to action.**
Built on a **120 BPM grid**: 1 beat = 15 frames, 1 bar = 60 frames, and every scene starts on a downbeat.
Compositions: `GInfinityStory` (16:9), `GInfinityStoryVertical` (9:16), `GInfinityStory4K`.

## Quick start (VS Code terminal, from `marketing/promo-video`)

One-time setup of every free tool (ffmpeg, Node packages, Playwright, Kokoro voice, audio libraries):

```bash
bash tools/setup.sh
```

Optional: sharp screenshots of your own app. Desktop pages are captured at 2×, phones at 3×.

```bash
npm run capture
```

Generate the voice, captions, the energetic music and all sound effects:

```bash
source ~/ginfinity-video-venv/bin/activate && bash tools/make_all.sh
```

Preview at http://localhost:3000/GInfinityStory. The preview is low resolution on purpose; the export is sharp.

```bash
npm run studio
```

Final export at maximum quality (lossless frames, CRF 12, slow encode), then loudness mastering:

```bash
npm run render:story:max && npm run master
```

The result is `out/ginfinity-story-master.mp4`. Other outputs:

| Command | You get |
|---|---|
| `npm run render:story` | A faster everyday render |
| `npm run render:story:vertical:max` | 9:16 for Reels, TikTok and Shorts |
| `npm run render:story:4k` | 3840×2160 for YouTube |
| `npm run render:story:prores` | ProRes 4444 for DaVinci Resolve |

**Optional:** set `story.motionBlur: true` in `src/config.ts` for cinematic motion blur. Rendering is about 6 times slower.

## Storyboard (2:00)

| Time | Scene | On screen | Music |
|---|---|---|---|
| 0:00 | **Hook** | A receipt prints down the screen in real time (coffee, Uber, Netflix…) with the total racing up in red ink; "Where did your money **go this month?**" | Filtered pulsing chords, soft kick, printer buzz |
| 0:04 | **Problem** | A messy desk: a lost TV-warranty receipt, a phone full of renewals, a broken spreadsheet, the group chat, an overdue bill, a sticky note. A red **rubber stamp** slams onto each on the beat ("LOST", "RENEWED", "#REF!", "WHO PAID?", "OVERDUE", "OVER BUDGET"), then "6 APPS · 0 ANSWERS" | Driving minor groove, stamp thuds |
| 0:12 | **Turn** | The desk wipes clean; one ink line runs in from the margin and draws the ∞ in blue; "What if it all lived in **one place?**" | Breakdown, riser, snare roll, one beat of silence |
| 0:16 | **01 See everything** | **DROP**: flash, logo slam, 3D laptop with the dashboard, glowing stat cards counting up | **Drop 1**: full energy |
| 0:24 | **02 Sync automatically** | Inside the laptop: search "Chase", the cursor clicks the tile, a secure-connect ring, then 6 transactions land on the beat (Refund / Not counted / Pending tags) | |
| 0:34 | 02 Or import | A CSV is dragged onto the drop zone, 2 duplicates are struck out, click "Import", it turns green: "3 imported" | |
| 0:40 | **03 Plan ahead** | Budget bars fill (Dining turns red), 3 goal rings, a warning toast slams in | |
| 0:48 | **04 Find hidden costs** | **3D phone**: yearly total counts up, 4 subscriptions with logos, tap Netflix and a cancel sheet slides up; price chips orbit | |
| 0:56 | **05 Share & split** | **Two phones**: tap "Add expense", type "Dinner at Luigi's" $120, split 3 ways. Sam's phone gets the notification; tap "Settle up", confetti, "All settled" | |
| 1:06 | 05 Capture everything | **Phone camera**: brackets lock onto a receipt, shutter flash, scan beam, fields fly into a card, "Matched". Then the **laptop vault**: type "warranty", it filters and glows | |
| 1:16 | **06 Track everything** | The camera pans across 3 cards: reimbursement steps to $0 owed, NVDA chart draws (+19.88%), spending donut and bars | |
| 1:24 | **07 Just ask** | **Phone chat with G**: two questions typed, the thinking dots, answers with highlighted numbers | Breakdown (no drums) |
| 1:32 | **08 Yours, everywhere** | Laptop switches through 4 designs every 2 beats, phone alongside | Groove returns |
| 1:38 | Privacy | Pulsing shield, 3 promises on the beat | Build |
| 1:42 | **Proof** | **DROP 2**: "NINE TOOLS." / "ONE APP." / "ZERO CHAOS.", 9 feature tiles fly in, merge into "∞ = GInfinity" | **Drop 2**: biggest |
| 1:50 | Montage | 8 cuts, one per beat, alternating laptop and phone | |
| 1:54 | **CTA** | Logo, "Your money, **finally in one place.**", pulsing **Join the free beta** button with a light sweep, web address | Final chord + hit |

**Look: "The Ledger".**
- The film plays out on warm, ruled ledger paper with a red margin, in black ink with a blue italic serif for key words.
- Key words get a highlighter swipe; problems are stamped in red rubber-stamp ink; one ink line becomes the ∞.
- The app's dark screens, 3D laptop and phones sit on the paper like objects on a desk, with soft contact shadows.
- Scenes change with clean slides and zoom-fades: no flashes, glows or particles.

## Change things

| You want to… | Edit |
|---|---|
| Change what the voice says, its timing or the voice | `voiceover/story.json`, then `bash tools/make_all.sh` |
| Change scene lengths | `scenes` in `voiceover/story.json`. Keep each as `bars × 60 + 12` (the last one `bars × 60`) and the total at 60 bars; then `make_all.sh` |
| Change a chapter | `src/story/scenes/Chapters1.tsx` (01–03), `Chapters2.tsx` (04–05), `Chapters3.tsx` (06–CTA), `Opening.tsx` (hook/problem/turn) |
| Change the paper look, ink, stamps | `src/story/paper.tsx` |
| Change the effects | `src/story/fx.tsx`; transitions in `src/story/transitions.tsx`; text animation in `src/story/type.tsx`; devices in `src/story/devices.tsx` |
| Change when sounds play | `src/story/sfx.ts` |
| Change how the music sounds | `tools/make_sound.py`: `story_music`, `MAJOR`, `LEAD` |
| Use a licensed track instead | Save it as `public/audio/story-music.mp3` (pick one at **120 BPM** so the cuts land on its beat) |
| Change volumes, text, captions, web address | `src/config.ts` |

**Coordinates:** every click and tap target is a named constant (for example `BANKS`, `IMPORT_BTN`, `ADD_BTN`) used by both the button and the cursor. Move a button by changing the constant, and the cursor follows.

## Free pro tools (optional)

| Tool | Use it for |
|---|---|
| **DaVinci Resolve** (free) | Grade the ProRes export, add film grain, final edit |
| **Audacity** (free) | Record your own voiceover |
| **Pixabay Music / YouTube Audio Library** | A licensed 120 BPM track if you prefer one |
| **Mixkit / Pixabay SFX** | Extra sound effects; drop them in `public/audio/sfx/` with the same names |
| **WhisperX** (`bash tools/setup.sh --whisperx`) | Exact word timing for captions from a human recording |

## Before publishing
- Some on-screen data is demo data: Sam, Priya, the Trader Joe's receipt, the goals. Don't present them as real customers.
- During the free beta, real bank linking is limited (Plaid Trial, 10 connections).
- Remotion is free for individuals and companies with up to 3 employees: https://www.remotion.dev/license
