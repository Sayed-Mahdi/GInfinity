/** Music grid helpers. 120 BPM at 30 fps: one beat = 15 frames, one bar = 60 frames. */
import plan from "../../voiceover/story.json";

export const BPM = plan.bpm;
export const BEAT = Math.round((plan.fps * 60) / plan.bpm); // 15
export const BAR = BEAT * 4;                                 // 60

/** 1 on each beat, decaying to 0 before the next: use for subtle "pump" on the kick. */
export const beatPulse = (frame: number, sharpness = 6) => {
  const phase = (frame % BEAT) / BEAT;
  return Math.exp(-phase * sharpness);
};

/** Frame of beat n (scene-relative). */
export const onBeat = (n: number) => n * BEAT;
