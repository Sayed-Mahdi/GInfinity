import { CHAOS_GLITCH_FRAME, CHAOS_TOAST_FRAMES } from "./scenes/Act1";
import { GAI_TYPING, MONTAGE_CUT } from "./scenes/Act3";
import { CONNECT_CLICKS, IMPORT_CLICK, IMPORT_DROP } from "./scenes/Features1";
import { RECEIPT_SNAP, SPLIT_CLICKS } from "./scenes/Features2";
import { STORY_SCENES, STORY_START as S } from "./timing";

/** Story sound effects on exact frames. Files come from `python tools/make_sound.py --story`. */
export type StorySound = "whoosh" | "pop" | "typing" | "counter" | "shimmer" | "riser" | "impact" | "notif" | "click" | "glitch" | "camera";
export type StoryCue = { sound: StorySound; frame: number; volume: number };

const range = (n: number, fn: (i: number) => StoryCue) => Array.from({ length: n }, (_, i) => fn(i));

export const STORY_CUES: StoryCue[] = [
  // Act 1: notifications pile up, glitch, silence, logo
  ...CHAOS_TOAST_FRAMES.map((fr, i) => ({ sound: "notif" as const, frame: S.chaos + fr, volume: 0.12 + i * 0.012 })),
  { sound: "glitch", frame: S.chaos + CHAOS_GLITCH_FRAME, volume: 0.45 },
  { sound: "impact", frame: S.reveal + 4, volume: 0.5 },
  { sound: "shimmer", frame: S.reveal + 10, volume: 0.5 },
  // whoosh into every scene from the overview on (not into chaos or the reveal)
  ...STORY_SCENES.slice(3).map(([name]) => ({ sound: "whoosh" as const, frame: S[name] - 4, volume: 0.26 })),
  // Act 2: UI sounds synced to the animations
  ...range(3, (i) => ({ sound: "pop", frame: S.overview + 40 + i * 12, volume: 0.13 })),
  ...CONNECT_CLICKS.slice(0, 1).map((fr) => ({ sound: "click" as const, frame: S.connectBank + fr, volume: 0.35 })),
  ...range(6, (i) => ({ sound: "pop", frame: S.connectBank + 128 + i * 8, volume: 0.09 })),
  { sound: "pop", frame: S.importStatement + IMPORT_DROP, volume: 0.22 },
  { sound: "click", frame: S.importStatement + IMPORT_CLICK, volume: 0.35 },
  { sound: "pop", frame: S.budgetsGoals + 88, volume: 0.16 },
  { sound: "counter", frame: S.subscriptions + 112, volume: 0.14 },
  { sound: "typing", frame: S.splitBills + 24, volume: 0.18 },
  ...SPLIT_CLICKS.map((fr) => ({ sound: "click" as const, frame: S.splitBills + fr, volume: 0.35 })),
  { sound: "camera", frame: S.receipts + RECEIPT_SNAP, volume: 0.4 },
  ...range(4, (i) => ({ sound: "pop", frame: S.receipts + 96 + i * 12, volume: 0.1 })),
  ...range(3, (i) => ({ sound: "pop", frame: S.reimbursements + 30 + i * 33, volume: 0.13 })),
  { sound: "typing", frame: S.vault + 40, volume: 0.16 },
  { sound: "counter", frame: S.investments + 10, volume: 0.12 },
  ...GAI_TYPING.map((fr) => ({ sound: "typing" as const, frame: S.gai + fr, volume: 0.18 })),
  ...range(9, (i) => ({ sound: "pop", frame: S.whyUs + 18 + i * 7, volume: 0.08 })),
  { sound: "shimmer", frame: S.whyUs + 160, volume: 0.35 },
  // Act 3: beat-synced cuts, then the build and the final hit
  ...range(9, (i) => ({ sound: "whoosh" as const, frame: S.montage + i * MONTAGE_CUT, volume: 0.12 })),
  { sound: "riser", frame: S.outro - 105, volume: 0.25 },
  { sound: "impact", frame: S.outro, volume: 0.42 },
  { sound: "shimmer", frame: S.outro + 4, volume: 0.4 },
  { sound: "click", frame: S.outro + 50, volume: 0.25 },
];
