/* AudioWorklet: float mic input to 80ms binary mono PCM16 packets. No data persistence. */
class GInfinityPCMProcessor extends AudioWorkletProcessor {
  constructor() { super(); this.frames = Math.max(128, Math.round(sampleRate * 0.08)); this.buffer = new Int16Array(this.frames); this.offset = 0; this.muted = false; this.port.onmessage = (event) => { if (event.data?.type === 'mute') this.muted = Boolean(event.data.value); }; }
  process(inputs) {
    const input = inputs[0]?.[0];
    if (!input) return true;
    for (let i = 0; i < input.length; i++) {
      const x = this.muted ? 0 : Math.max(-1, Math.min(1, input[i]));
      this.buffer[this.offset++] = x < 0 ? Math.round(x * 32768) : Math.round(x * 32767);
      if (this.offset === this.frames) {
        const chunk = this.buffer;
        this.port.postMessage(chunk.buffer, [chunk.buffer]);
        this.buffer = new Int16Array(this.frames);
        this.offset = 0;
      }
    }
    return true;
  }
}
registerProcessor('ginfinity-pcm-capture', GInfinityPCMProcessor);
