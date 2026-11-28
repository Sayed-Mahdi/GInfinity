import { BEAT } from "./beat";
import { BANK_CLICK, BANK_ROWS_START, IMPORT_CLICK_F, IMPORT_DROP_F } from "./scenes/Chapters1";
import { RECEIPT_SNAP_F, SPLIT_TAPS, SUBS_TAP, VAULT_AT } from "./scenes/Chapters2";
import { GAI_TYPING_FRAMES, THEME_SWITCH } from "./scenes/Chapters3";
import { STORY_SCENES, STORY_START as S } from "./timing";

/** Story sound effects on exact frames. Files come from `python tools/make_sound.py --story`. */
export type StorySound = "whoosh" | "pop" | "typing" | "counter" | "shimmer" | "riser" | "impact" | "notif" | "click" | "glitch" | "camera" | "hit" | "swoosh" | "success";
export type StoryCue = { sound: StorySound; frame: number; volume: number };
const range = (n: number, fn: (i: number) => StoryCue) => Array.from({ length: n }, (_, i) => fn(i));

export const STORY_CUES: StoryCue[] = [
  // transitions: a swoosh into every scene, a heavy hit on the two drops and the CTA
  ...STORY_SCENES.slice(1).map(([name]) => ({ sound: "swoosh" as const, frame: S[name] - 6, volume: 0.3 })),
  { sound: "hit", frame: S.overview, volume: 0.7 }, { sound: "hit", frame: S.proof, volume: 0.7 }, { sound: "hit", frame: S.cta, volume: 0.6 },
  // hook + problem
  { sound: "glitch", frame: S.hook + 72, volume: 0.35 },
  ...range(6, (i) => ({ sound: "notif", frame: S.problem + i * BEAT * 2, volume: 0.22 })),
  { sound: "glitch", frame: S.problem + 168, volume: 0.45 },
  { sound: "hit", frame: S.problem + 180, volume: 0.45 }, { sound: "hit", frame: S.problem + 210, volume: 0.5 },
  // turn: rewind swell, the idea, riser into the drop
  { sound: "riser", frame: S.turn + 10, volume: 0.35 }, { sound: "shimmer", frame: S.turn + 34, volume: 0.45 },
  // 01 overview
  { sound: "shimmer", frame: S.overview + 2, volume: 0.4 },
  ...range(3, (i) => ({ sound: "pop", frame: S.overview + 60 + i * 15, volume: 0.2 })),
  ...range(3, (i) => ({ sound: "counter", frame: S.overview + 60 + i * 15, volume: 0.08 })),
  // 02 bank sync + import
  { sound: "typing", frame: S.bankSync + 10, volume: 0.16 }, { sound: "click", frame: S.bankSync + BANK_CLICK, volume: 0.45 },
  { sound: "success", frame: S.bankSync + BANK_ROWS_START - 10, volume: 0.35 },
  ...range(6, (i) => ({ sound: "pop", frame: S.bankSync + BANK_ROWS_START + i * (BEAT / 2), volume: 0.14 })),
  { sound: "pop", frame: S.importStatement + IMPORT_DROP_F, volume: 0.3 }, { sound: "click", frame: S.importStatement + IMPORT_CLICK_F, volume: 0.45 },
  { sound: "success", frame: S.importStatement + IMPORT_CLICK_F + 4, volume: 0.3 },
  // 03 budgets: warning
  { sound: "notif", frame: S.budgetsGoals + BEAT * 7, volume: 0.3 },
  // 04 subscriptions
  ...range(4, (i) => ({ sound: "pop", frame: S.subscriptions + 40 + i * BEAT, volume: 0.15 })),
  { sound: "counter", frame: S.subscriptions + 40, volume: 0.12 }, { sound: "click", frame: S.subscriptions + SUBS_TAP, volume: 0.4 },
  // 05 split bills + receipts/vault
  ...SPLIT_TAPS.map((fr) => ({ sound: "click" as const, frame: S.splitBills + fr, volume: 0.4 })),
  { sound: "typing", frame: S.splitBills + SPLIT_TAPS[0] + 14, volume: 0.16 },
  { sound: "notif", frame: S.splitBills + SPLIT_TAPS[1] + 34, volume: 0.3 },
  { sound: "success", frame: S.splitBills + SPLIT_TAPS[2] + 4, volume: 0.45 },
  { sound: "camera", frame: S.receiptsVault + RECEIPT_SNAP_F, volume: 0.5 },
  ...range(4, (i) => ({ sound: "pop", frame: S.receiptsVault + RECEIPT_SNAP_F + 56 + i * (BEAT / 2), volume: 0.14 })),
  { sound: "swoosh", frame: S.receiptsVault + VAULT_AT - 10, volume: 0.3 }, { sound: "typing", frame: S.receiptsVault + VAULT_AT + 40, volume: 0.16 },
  // 06 track everything: camera moves
  { sound: "swoosh", frame: S.trackEverything + 70, volume: 0.22 }, { sound: "swoosh", frame: S.trackEverything + 150, volume: 0.22 },
  { sound: "success", frame: S.trackEverything + 64, volume: 0.25 },
  // 07 G AI
  ...GAI_TYPING_FRAMES.map((fr) => ({ sound: "typing" as const, frame: S.gai + fr, volume: 0.18 })),
  // 08 everywhere: theme switches on the beat
  ...range(3, (i) => ({ sound: "swoosh" as const, frame: S.everywhere + 20 + (i + 1) * THEME_SWITCH, volume: 0.16 })),
  // privacy
  ...range(3, (i) => ({ sound: "pop", frame: S.privacy + 30 + i * BEAT, volume: 0.18 })),
  // proof (second drop)
  ...range(3, (i) => ({ sound: "hit", frame: S.proof + i * BEAT * 2, volume: 0.35 })),
  ...range(9, (i) => ({ sound: "pop", frame: S.proof + BEAT * 6 + i * 3, volume: 0.08 })),
  { sound: "riser", frame: S.proof + BEAT * 9, volume: 0.25 }, { sound: "shimmer", frame: S.proof + BEAT * 14, volume: 0.4 },
  // montage: a hit on every cut
  ...range(8, (i) => ({ sound: "swoosh" as const, frame: S.montage + i * BEAT, volume: 0.14 })),
  // CTA
  { sound: "impact", frame: S.cta, volume: 0.45 }, { sound: "shimmer", frame: S.cta + 4, volume: 0.4 }, { sound: "success", frame: S.cta + BEAT * 3, volume: 0.35 },
];
