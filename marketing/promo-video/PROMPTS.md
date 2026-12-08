# Prompts for Claude Code in VS Code

Copy one into Claude Code (the VS Code extension or `claude` in the terminal), opened in
`marketing/promo-video`. Each prompt is scoped to a few files, so it stays quick and cheap.
**Tip:** ask Claude to *edit only*, then preview yourself with `npm run studio`. Rendering inside
the chat wastes tokens.

---

### Change the voice
> In `voiceover/story.json`, change `"voice"` to `am_michael`. Don't run anything.

Then run `source ~/ginfinity-video-venv/bin/activate && bash tools/make_all.sh`.

### Rewrite the voiceover
> Rewrite the `lines` in `voiceover/story.json` to sound more [premium / friendly / energetic]. Keep the same scenes and offsets, keep each line short enough to fit its scene at about 2.6 words per second, and keep the claims accurate to the app. Edit only that file.

### Make a scene longer and keep 2:00
> In `voiceover/story.json`, make `splitBills` one bar (60 frames) longer and `trackEverything` one bar shorter, so the total stays 3600 and every scene still starts on a bar line. Edit only that file.

### Polish one feature demo
> In `src/story/scenes/Chapters2.tsx`, improve the `SplitBills` scene: [describe what you want]. Keep its length, use the named coordinate constants (`ADD_BTN`, `SAVE_BTN`, `SETTLE_BTN`) for both buttons and taps, keep `SPLIT_TAPS` in sync with the taps, and reuse `devices.tsx`, `mobile.tsx` and `fx.tsx`. Don't run renders.

### Add a new feature scene
> Add a new chapter scene called `goalsDeepDive` (2 bars = 132 frames) after `budgetsGoals`: [describe it]. Build it in `src/story/scenes/Chapters1.tsx` with `ChapterScene`, `GlowCard` and the 3D devices. Register it in `SCENE_COMPONENTS` and `INTO` in `src/story/StoryVideo.tsx`, add it plus a voice line to `voiceover/story.json`, and remove 2 bars elsewhere so the total stays 3600. Don't run renders.

### Change music mood
> In `tools/make_sound.py`, change the story track (`story_music`): [e.g. "brighter lead melody", "heavier drop", "add a vocal-chop style pluck"]. Keep 120 BPM and the section timing from `voiceover/story.json`. Edit only that file.

Then run `python tools/make_sound.py --story`.

### Fix something you saw in the preview
> In the StalkMoneyStory preview at frame [number], [describe the problem, e.g. "the Balances card overlaps the title in the vertical version"]. Find the scene for that frame (see `STORY.md` storyboard) and fix only that scene's layout.

### Rebrand text everywhere
> In `src/config.ts`, set the URL to `[your-domain]`, the button to `[text]` and the subtitle to `[text]`. Edit only that file.

### Check the code without rendering
> Run `npx tsc --noEmit` in `marketing/promo-video` and fix any type errors. Don't render.
