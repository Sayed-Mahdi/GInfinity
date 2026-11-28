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
> In `voiceover/story.json`, make `splitBills` 60 frames longer and take 60 frames from `analytics`, so the total stays 3600. Edit only that file.

### Polish one feature demo
> In `src/story/scenes/Features2.tsx`, improve the `SplitBills` scene: [describe what you want, e.g. "show the group list first, then open Weekend trip"]. Keep the same duration (270 frames), reuse components from `src/story/ui.tsx`, and keep `SPLIT_CLICKS` matching the cursor clicks. Don't run renders.

### Add a new feature scene
> Add a new story scene called `goals` (180 frames) after `budgetsGoals`: [describe it]. Create it in `src/story/scenes/Features1.tsx` using `StoryScene` and the `ui.tsx` components. Register it in `SCENE_COMPONENTS` in `src/story/StoryVideo.tsx`, add it to `scenes` in `voiceover/story.json` with a voice line, and shorten other scenes so the total stays 3600 frames. Don't run renders.

### Change music mood
> In `tools/make_sound.py`, make the story score [warmer / more cinematic / more upbeat]: [e.g. "use a slower 100 BPM feel and longer pad releases"]. Keep the section timing from `voiceover/story.json`. Edit only that file.

Then run `python tools/make_sound.py --story`.

### Fix something you saw in the preview
> In the GInfinityStory preview at frame [number], [describe the problem, e.g. "the Balances card overlaps the title in the vertical version"]. Find the scene for that frame (see `STORY.md` storyboard) and fix only that scene's layout.

### Rebrand text everywhere
> In `src/config.ts`, set the URL to `[your-domain]`, the button to `[text]` and the subtitle to `[text]`. Edit only that file.

### Check the code without rendering
> Run `npx tsc --noEmit` in `marketing/promo-video` and fix any type errors. Don't render.
