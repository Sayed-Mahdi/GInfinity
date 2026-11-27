/**
 * Scene lengths in frames (30 frames = 1 second). Transitions overlap neighbouring scenes by
 * TRANSITION frames, so the total is sum(scenes) - TRANSITION * (scenes - 1).
 * The default adds up to exactly 60 seconds (1800 frames).
 */
export const FPS = 30;
export const TRANSITION = 15;

export const SCENES = {
  intro: 120,
  problem: 150,
  overview: 210,
  banking: 210,
  planning: 180,
  subscriptions: 165,
  gsuite: 180,
  gai: 180,
  themes: 150,
  phone: 120,
  security: 135,
  outro: 165,
} as const;

export const TOTAL_FRAMES =
  Object.values(SCENES).reduce((a, b) => a + b, 0) - TRANSITION * (Object.keys(SCENES).length - 1);

/** Frame where each scene starts on the final timeline (scenes overlap by TRANSITION). */
export const SCENE_START = (() => {
  const starts = {} as Record<keyof typeof SCENES, number>;
  let at = 0;
  for (const [name, length] of Object.entries(SCENES) as [keyof typeof SCENES, number][]) {
    starts[name] = at;
    at += length - TRANSITION;
  }
  return starts;
})();
