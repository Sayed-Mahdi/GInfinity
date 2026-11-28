import plan from "../../voiceover/story.json";

/** Story timeline, read from voiceover/story.json (shared with the voice and music generators). */
export type StoryScene = (typeof plan.scenes)[number][0];
export const STORY_FPS = plan.fps;
export const STORY_TRANSITION = plan.transition;
export const STORY_SCENES = plan.scenes as [string, number][];
export const STORY_TOTAL =
  STORY_SCENES.reduce((a, [, len]) => a + len, 0) - STORY_TRANSITION * (STORY_SCENES.length - 1);

/** Frame where each scene starts on the final timeline. */
export const STORY_START: Record<string, number> = (() => {
  const out: Record<string, number> = {};
  let frame = 0;
  for (const [name, len] of STORY_SCENES) {
    out[name] = frame;
    frame += len - STORY_TRANSITION;
  }
  return out;
})();

export const storyLength = (name: string) => STORY_SCENES.find(([n]) => n === name)?.[1] ?? 0;
