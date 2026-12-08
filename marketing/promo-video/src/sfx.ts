import { SCENE_START as S } from "./timing";

/**
 * Sound effects, placed on exact frames. Made by tools/make_sound.py (original, synthesised).
 * Frame offsets match the animations in each scene file, e.g. the Overview callouts pop in at
 * 60 + i * 18 frames, so their "pop" sounds use the same numbers.
 */
export type Cue = { sound: "whoosh" | "pop" | "typing" | "counter" | "shimmer" | "riser" | "impact"; frame: number; volume: number };

const range = (n: number, f: (i: number) => Cue) => Array.from({ length: n }, (_, i) => f(i));
const sceneOrder = Object.keys(S) as (keyof typeof S)[];

export const CUES: Cue[] = [
  { sound: "shimmer", frame: 4, volume: 0.55 },                                              // logo draws
  // a whoosh into every scene change
  ...sceneOrder.slice(1).map((name) => ({ sound: "whoosh" as const, frame: S[name] - 4, volume: 0.3 })),
  // "too many places" chips, then the infinity mark
  ...range(8, (i) => ({ sound: "pop", frame: S.problem + 4 + i * 4, volume: 0.07 })),
  { sound: "shimmer", frame: S.problem + 92, volume: 0.3 },
  // Overview callouts, Bank sync pills
  ...range(3, (i) => ({ sound: "pop", frame: S.overview + 60 + i * 18, volume: 0.14 })),
  ...range(4, (i) => ({ sound: "pop", frame: S.banking + 55 + i * 16, volume: 0.13 })),
  // planning cards, subscriptions counter and logos, G Suite tiles
  ...range(3, (i) => ({ sound: "pop", frame: S.planning + 18 + i * 10, volume: 0.1 })),
  { sound: "counter", frame: S.subscriptions + 30, volume: 0.16 },
  ...range(3, (i) => ({ sound: "pop", frame: S.subscriptions + 60 + i * 12, volume: 0.1 })),
  ...range(4, (i) => ({ sound: "pop", frame: S.gsuite + 16 + i * 8, volume: 0.1 })),
  // G AI: typing, then G's answer
  { sound: "typing", frame: S.gai + 22, volume: 0.22 },
  { sound: "pop", frame: S.gai + 95, volume: 0.18 },
  // privacy ticks
  ...range(3, (i) => ({ sound: "pop", frame: S.security + 30 + i * 14, volume: 0.14 })),
  // build into the call to action
  { sound: "riser", frame: S.outro - 105, volume: 0.26 },
  { sound: "impact", frame: S.outro - 3, volume: 0.38 },
  { sound: "shimmer", frame: S.outro + 2, volume: 0.4 },
  { sound: "pop", frame: S.outro + 40, volume: 0.2 },                                        // button
];
