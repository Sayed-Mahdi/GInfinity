/** Pure, testable local policy. Do not assume RMS alone is reliable speech recognition. */
export const VOICE_PACKET_LIMIT = 300; // maximum audible packets (~24 seconds at 80 ms each); silence is excluded
export const VOICE_BUFFER_SECONDS = 2.0;
export const ECHO_TAIL_MS = 850;
export const VOICE_SILENCE_RMS = 0.0015; // omit idle and near-silent PCM chunks from playback and speech limits
export const NO_AUDIO_RESET_LIMIT = 36; // legacy diagnostic; never reconnect on silence

export function repeatedAnswer(text: string): boolean {
  const words = text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').trim().split(/\s+/).filter(Boolean);
  if (words.length < 9) return false;
  // Non-overlapping repeated sequences, not overlapping n-grams within a single normal phrase.
  for (const size of [3, 4, 5, 6, 7, 8]) {
    const seen = new Map<string, number[]>();
    for (let i = 0; i <= words.length - size; i++) {
      const key = words.slice(i, i + size).join(' ');
      const earlier = seen.get(key) ?? [];
      if (earlier.length && i - earlier[earlier.length - 1] >= size) {
        earlier.push(i);
        if (earlier.length >= 3) return true;
      } else if (!earlier.length) earlier.push(i);
      seen.set(key, earlier);
    }
  }
  return false;
}

export class LocalSpeechGate {
  private noiseFloor = 0.01;
  private heard = 0;
  private interruptFrames = 0;
  private guardUntil = 0;
  /** True only after sufficiently sustained local microphone speech, not a server VAD event. */
  authorized = false;

  reset(now = 0, guardMs = 0) {
    this.heard = 0;
    this.interruptFrames = 0;
    this.authorized = false;
    this.guardUntil = now + guardMs;
  }
  authorizeReplayedUserSpeech() { this.authorized = true; this.heard = 3; }
  inspect(rms: number, now: number, speaking: boolean, autoInterrupt: boolean, outputRms: number, startedAt: number) {
    if (speaking) {
      this.heard = 0;
      // Conservative interruption; disabled on speakers by default because mic energy cannot
      // reliably distinguish a user's voice from the laptop's own speaker output.
      const threshold = Math.max(0.15, this.noiseFloor * 7, outputRms * 1.1);
      if (autoInterrupt && now - startedAt > 850 && rms > threshold) this.interruptFrames++;
      else this.interruptFrames = Math.max(0, this.interruptFrames - 2);
      const interrupt = this.interruptFrames >= 7; // 560 ms of strong user audio
      if (interrupt) this.interruptFrames = 0;
      return { sendInput: false, interrupted: interrupt, authorized: this.authorized };
    }
    this.interruptFrames = 0;
    if (now < this.guardUntil) return { sendInput: false, interrupted: false, authorized: false };
    if (rms < 0.045) this.noiseFloor = Math.min(0.035, Math.max(0.003, this.noiseFloor * 0.985 + rms * 0.015));
    const threshold = Math.max(0.018, this.noiseFloor * 2.8);
    if (rms > threshold) this.heard++;
    else this.heard = Math.max(0, this.heard - 1);
    if (this.heard >= 3) this.authorized = true; // local mic speech, minimum 240ms
    return { sendInput: true, interrupted: false, authorized: this.authorized };
  }
}

/** Measure audio energy directly from base64 PCM16 samples. Avoid counting server silence as speech. */
export function pcm16Base64Rms(encoded: string): number {
  const data = atob(encoded);
  if (data.length === 0 || data.length % 2 !== 0) return Number.NaN;
  let sum = 0, count = 0;
  // Roughly 240 samples sampled per 80 ms chunk is sufficient for silence rejection.
  for (let i = 0; i + 1 < data.length; i += 16) {
    const unsigned = data.charCodeAt(i) | (data.charCodeAt(i + 1) << 8);
    const signed = unsigned > 32767 ? unsigned - 65536 : unsigned;
    const value = signed / 32768;
    sum += value * value;
    count++;
  }
  return count ? Math.sqrt(sum / count) : Number.NaN;
}
