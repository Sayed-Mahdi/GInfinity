import { Easing, interpolate, spring } from "remotion";
import { EASE } from "../theme";

export const ease = Easing.bezier(...EASE);

/** 0 → 1 over [start, end] frames with the house ease, clamped. */
export const progress = (frame: number, start: number, end: number, easing = ease) =>
  interpolate(frame, [start, end], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing });

/** Soft, slightly bouncy entrance used for UI elements. */
export const pop = (frame: number, fps: number, delay = 0, damping = 14) =>
  spring({ frame, fps, delay, config: { damping, stiffness: 120, mass: 0.7 } });

/** Calm entrance without overshoot, for big surfaces. */
export const glide = (frame: number, fps: number, delay = 0, durationInFrames = 40) =>
  spring({ frame, fps, delay, durationInFrames, config: { damping: 200 } });

/** Fades a whole scene out over its last `frames` frames (used where no transition follows). */
export const fadeOut = (frame: number, total: number, frames = 12) =>
  interpolate(frame, [total - frames, total], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
