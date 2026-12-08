"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Headphones, Mic, MicOff, Sparkles, Square, X } from "lucide-react";
import { LocalSpeechGate, ECHO_TAIL_MS, VOICE_SILENCE_RMS, pcm16Base64Rms, repeatedAnswer, VOICE_BUFFER_SECONDS, VOICE_PACKET_LIMIT } from "./g-voice-turn-policy";

type Props = { onClose: () => void; onAsk: (question: string) => Promise<string | null>; onLocal: () => void };
type Phase = "connecting" | "listening" | "hearing" | "thinking" | "speaking" | "muted" | "error";
type VoiceEvent = {
  type?: string; transcript?: string; delta?: string; audio?: string;
  name?: string; call_id?: string; arguments?: string;
  error?: { message?: string; code?: string }; message?: string;
};

function decodePCM16(base64: string, ctx: AudioContext): AudioBuffer {
  const bytes = atob(base64);
  if (bytes.length < 2 || bytes.length % 2 !== 0) throw new Error("Malformed 24 kHz PCM16 audio");
  const view = new DataView(new ArrayBuffer(bytes.length));
  for (let i = 0; i < bytes.length; i++) view.setUint8(i, bytes.charCodeAt(i));
  const audio = ctx.createBuffer(1, bytes.length / 2, 24000);
  const dst = audio.getChannelData(0);
  for (let i = 0; i < dst.length; i++) dst[i] = view.getInt16(i * 2, true) / 32768;
  return audio;
}
function rms(frame: ArrayBuffer): number {
  const dv = new DataView(frame);
  let sum = 0, count = 0;
  for (let i = 0; i + 1 < dv.byteLength; i += 8) {
    const sample = dv.getInt16(i, true) / 32768;
    sum += sample * sample; count++;
  }
  return count ? Math.sqrt(sum / count) : 0;
}

export default function GVoiceNemotron({ onClose, onAsk, onLocal }: Props) {
  const [phase, setPhase] = useState<Phase>("connecting");
  const [error, setError] = useState("");
  const [heard, setHeard] = useState("");
  const [answered, setAnswered] = useState("");
  const [muted, setMuted] = useState(false);
  const [autoInterrupt, setAutoInterrupt] = useState(false);
  const [status, setStatus] = useState("Waiting for your first question. The microphone opens when you start the conversation.");
  const [metrics, setMetrics] = useState({ recv: 0, played: 0, ignored: 0, resets: 0 });
  const [latency, setLatency] = useState<number | null>(null);

  const active = useRef(false);
  const connected = useRef(false);
  const ws = useRef<WebSocket | null>(null);
  const audioCtx = useRef<AudioContext | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const worklet = useRef<AudioWorkletNode | null>(null);
  const micSource = useRef<MediaStreamAudioSourceNode | null>(null);
  const sink = useRef<GainNode | null>(null);
  const sources = useRef(new Set<AudioBufferSourceNode>());
  const nextPlay = useRef(0);
  const lastAudioPacketAt = useRef(0);
  const outputStartedAt = useRef(0);
  const outputRMS = useRef(0);
  const outputCount = useRef(0);
  const unsolicitedCount = useRef(0);
  const responseDone = useRef(false);
  const outputActive = useRef(false);
  const mutedRef = useRef(false);
  const autoRef = useRef(false);
  const hasPlayedAudio = useRef(false);
  const gate = useRef(new LocalSpeechGate());
  const answeredRef = useRef("");
  const onAskRef = useRef(onAsk);
  const pending = useRef<ArrayBuffer[]>([]);
  const collectingBarge = useRef(false);
  const micHistory = useRef<ArrayBuffer[]>([]);
  const spokenAt = useRef(0);
  const metricsRef = useRef({ recv: 0, played: 0, ignored: 0, resets: 0 });
  const retries = useRef<number[]>([]);
  const connectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const watchdog = useRef<ReturnType<typeof setInterval> | null>(null);
  const sessionNonce = useRef(0);
  const answeredTools = useRef(new Set<string>());
  const waitingTool = useRef(false);
  const connectingSince = useRef(0);

  useEffect(() => { onAskRef.current = onAsk; }, [onAsk]);
  function inc(key: keyof typeof metricsRef.current) {
    const c = metricsRef.current; c[key]++;
    if (c[key] === 1 || c[key] % 8 === 0) setMetrics({ ...c });
  }
  function setPhaseIf(next: Phase) { if (active.current) setPhase(next); }
  function clearPlayback() {
    // Stopping a source may invoke onended asynchronously; callbacks never own turn state.
    for (const source of sources.current) { source.onended = null; try { source.stop(0); } catch { /* ended */ } source.disconnect(); }
    sources.current.clear();
    nextPlay.current = audioCtx.current?.currentTime ?? 0;
    outputRMS.current = 0;
    outputStartedAt.current = 0;
  }
  function disconnectSocket(reason: string) {
    connected.current = false;
    const old = ws.current;
    ws.current = null;
    sessionNonce.current++;
    if (!old) return;
    old.onopen = null; old.onmessage = null; old.onerror = null; old.onclose = null;
    if (old.readyState === WebSocket.CONNECTING || old.readyState === WebSocket.OPEN) {
      // Do not use session.close: NVIDIA documents that it drains generated audio.
      try { old.close(4000, reason.slice(0, 80)); } catch { try { old.close(); } catch { /* ignore */ } }
    }
  }
  function shutdown() {
    active.current = false;
    if (connectTimer.current) clearTimeout(connectTimer.current);
    if (watchdog.current) clearInterval(watchdog.current);
    connectTimer.current = null; watchdog.current = null;
    disconnectSocket("voice window closed");
    worklet.current?.disconnect(); worklet.current = null;
    micSource.current?.disconnect(); micSource.current = null;
    sink.current?.disconnect(); sink.current = null;
    stream.current?.getTracks().forEach(t => t.stop()); stream.current = null;
    clearPlayback();
    if (audioCtx.current && audioCtx.current.state !== "closed") void audioCtx.current.close().catch(() => {});
    audioCtx.current = null;
  }
  function tooManyResets(now: number): boolean {
    retries.current = retries.current.filter(t => now - t < 45000);
    retries.current.push(now);
    return retries.current.length > 4;
  }
  function recovery(reason: string, replay = false, userInitiated = false) {
    if (!active.current) return;
    const now = performance.now();
    if (!userInitiated && tooManyResets(now)) {
      shutdown();
      setError("Nemotron is repeatedly producing unwanted speech. This model is unstable in the current audio setup. Switch to original local voice, or End and retry with headphones.");
      setStatus("Automatic reconnect stopped to protect your GPU and prevent loops.");
      setPhase("error");
      return;
    }
    inc("resets");
    if (replay) {
      // Last 0.8 seconds of local microphone, pre-roll for the user's interruption.
      pending.current = micHistory.current.slice(-10);
      collectingBarge.current = true;
    } else { pending.current = []; collectingBarge.current = false; }
    clearPlayback();
    outputActive.current = false; responseDone.current = false; waitingTool.current = false;
    outputCount.current = 0; unsolicitedCount.current = 0;
    answeredRef.current = "";
    disconnectSocket("turn finished");
    gate.current.reset(now, replay ? 0 : ECHO_TAIL_MS);
    setPhase("connecting");
    setStatus(reason + " Reconnecting to listening automatically.");
    if (connectTimer.current) clearTimeout(connectTimer.current);
    connectTimer.current = setTimeout(() => {
      connectTimer.current = null;
      if (active.current) connectSocket();
    }, 800);
  }
  function finishTurn() {
    if (!active.current) return;
    if (sources.current.size || waitingTool.current) return;
    outputActive.current = false;
    responseDone.current = false;
    outputCount.current = 0;
    hasPlayedAudio.current = false;
    unsolicitedCount.current = 0;
    gate.current.reset(performance.now(), ECHO_TAIL_MS);
    setPhaseIf(mutedRef.current ? "muted" : "listening");
    setStatus("G has finished. Ask your next question; no Resume button needed.");
  }
  function maybeFinishTurn() {
    if (!outputActive.current) return;
    if (sources.current.size) return;
    if (responseDone.current || (hasPlayedAudio.current && performance.now() - lastAudioPacketAt.current > 1100)) finishTurn();
  }
  function enqueue(base64: string) {
    const ctx = audioCtx.current;
    if (!ctx || ctx.state === "closed") return;
    try {
      const buffer = decodePCM16(base64, ctx);
      if (ctx.state === "suspended") void ctx.resume().catch(() => setStatus("Click Test speakers to unlock audio output."));
      if (nextPlay.current - ctx.currentTime > VOICE_BUFFER_SECONDS) {
        recovery("Speech backlog stopped before it could replay old audio.");
        return;
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer; src.connect(ctx.destination);
      const samples = buffer.getChannelData(0);
      let power = 0, count = 0;
      for (let i = 0; i < samples.length; i += 16) { power += samples[i] * samples[i]; count++; }
      outputRMS.current = Math.sqrt(power / Math.max(count, 1));
      const at = Math.max(ctx.currentTime + 0.03, nextPlay.current);
      nextPlay.current = at + buffer.duration;
      lastAudioPacketAt.current = performance.now();
      if (!outputStartedAt.current) outputStartedAt.current = performance.now();
      src.onended = () => { sources.current.delete(src); src.disconnect(); maybeFinishTurn(); };
      sources.current.add(src); src.start(at);
      inc("played");
      hasPlayedAudio.current = true;
      outputActive.current = true;
      if (spokenAt.current) { setLatency(Math.round(performance.now() - spokenAt.current)); spokenAt.current = 0; }
      setPhaseIf("speaking");
    } catch { setStatus("Incoming PCM audio was malformed. Check the Nemotron runtime logs."); }
  }
  async function financialTool(packet: VoiceEvent, origin: WebSocket) {
    if (packet.name !== "ask_g_finances" || !packet.call_id || answeredTools.current.has(packet.call_id)) return;
    answeredTools.current.add(packet.call_id);
    if (!gate.current.authorized) return;
    waitingTool.current = true;
    setPhaseIf("thinking");
    let output = "I couldn't retrieve that financial information. Please try again.";
    try {
      const obj: unknown = JSON.parse(packet.arguments || "{}");
      const q = obj && typeof obj === "object" && "question" in obj && typeof (obj as {question?: unknown}).question === "string"
        ? (obj as {question: string}).question.slice(0, 600) : "";
      if (q) output = (await onAskRef.current(q))?.slice(0, 5000) || output;
    } catch { /* fail closed */ }
    if (!active.current || ws.current !== origin || origin.readyState !== WebSocket.OPEN) return;
    responseDone.current = false; outputActive.current = true;
    origin.send(JSON.stringify({ type: "conversation.item.create", item: { type: "function_call_output", call_id: packet.call_id, output } }));
    waitingTool.current = false;
    setAnswered(output.slice(0, 600));
  }
  function handlePacket(event: VoiceEvent, origin: WebSocket) {
    if (origin !== ws.current || !active.current) return;
    switch (event.type) {
      case "session.updated": {
        connected.current = true;
        connectingSince.current = 0;
        setPhaseIf(mutedRef.current ? "muted" : "listening");
        setStatus("Ready. Ask G a question.");
        if (collectingBarge.current && pending.current.length) {
          gate.current.authorizeReplayedUserSpeech();
          for (const buf of pending.current) if (origin.bufferedAmount < 128000) origin.send(buf);
          pending.current = []; collectingBarge.current = false;
          setPhaseIf("hearing");
        }
        break;
      }
      case "input_audio_buffer.speech_started":
        if (gate.current.authorized && !outputActive.current) { setHeard(""); setPhaseIf("hearing"); }
        break;
      case "input_audio_buffer.speech_stopped":
        if (gate.current.authorized && !outputActive.current) {
          spokenAt.current = performance.now();
          setPhaseIf("thinking");
        }
        break;
      case "conversation.item.input_audio_transcription.delta":
        if (gate.current.authorized && !outputActive.current && event.delta) setHeard(v => (v + event.delta).slice(-700));
        break;
      case "conversation.item.input_audio_transcription.completed":
        if (gate.current.authorized && !outputActive.current && event.transcript) setHeard(event.transcript.slice(0, 700));
        break;
      case "response.created":
        if (gate.current.authorized && !outputActive.current) { outputActive.current = true; responseDone.current = false; outputCount.current = 0; hasPlayedAudio.current = false; answeredRef.current = ""; setAnswered(""); }
        break;
      case "response.output_audio.delta":
      case "response.audio.delta": {
        const b64 = typeof event.delta === "string" ? event.delta : event.audio;
        if (!b64) break;
        inc("recv");
        // Native VoiceChat streams PCM even during long quiet intervals. Count only
        // meaningful sound; the standalone client appends 20 seconds of silence.
        // Counting those zero-volume chunks caused spurious voice resets.
        let level: number;
        try { level = pcm16Base64Rms(b64); } catch { inc("ignored"); break; }
        if (!Number.isFinite(level)) { inc("ignored"); break; }
        if (level < VOICE_SILENCE_RMS) { inc("ignored"); break; }
        if (!gate.current.authorized) {
          // Unprompted speech is suppressed, but does not cause a reconnection
          // storm: let the currently connected model receive the next question.
          inc("ignored"); unsolicitedCount.current++;
          break;
        }
        outputActive.current = true;
        if (++outputCount.current > VOICE_PACKET_LIMIT) { recovery("Overlong spoken reply stopped."); break; }
        enqueue(b64);
        break;
      }
      case "response.output_audio_transcript.delta":
      case "response.audio_transcript.delta":
        if (!gate.current.authorized || !event.delta) break;
        answeredRef.current += event.delta;
        setAnswered(answeredRef.current.slice(-900));
        if (repeatedAnswer(answeredRef.current)) recovery("Repeated speech detected and stopped.");
        break;
      case "response.output_audio_transcript.done":
        if (gate.current.authorized && event.transcript) setAnswered(event.transcript.slice(-900));
        break;
      case "response.done":
        responseDone.current = true;
        if (!waitingTool.current) maybeFinishTurn();
        break;
      case "response.function_call_arguments.done":
        if (event.name === "ask_g_finances" && gate.current.authorized) {
          waitingTool.current = true;
          void financialTool(event, origin);
        }
        break;
      case "error": {
        const msg = event.error?.message || event.message || "Unknown voice server error";
        if (/maximum concurrent streams|stream.*limit/i.test(msg)) { recovery("Waiting for the GPU speech stream to be released."); break; }
        setError(msg.slice(0, 400)); setPhase("error"); shutdown(); break;
      }
    }
  }
  function connectSocket() {
    if (!active.current || !audioCtx.current) return;
    disconnectSocket("new session");
    connectingSince.current = performance.now();
    const nonce = sessionNonce.current;
    const sock = new WebSocket("ws://127.0.0.1:8080/v1/realtime");
    ws.current = sock;
    sock.onopen = () => {
      if (!active.current || ws.current !== sock || nonce !== sessionNonce.current) return;
      const ctx = audioCtx.current;
      if (!ctx) return;
      sock.send(JSON.stringify({ type: "session.update", session: {
        audio: { input: { format: { type: "audio/pcm", rate: ctx.sampleRate } }, output: { format: { type: "audio/pcm", rate: 24000 } } },
        instructions: "You are G. Respond ONLY after an actual user question. Never greet on connection. Keep answers under two short sentences. Never repeat yourself, never say you are listening repeatedly. Be natural, conversational and concise. Use ask_g_finances ONLY for the signed-in user's financial data. Do not ask for account numbers, passwords, PINs, or credentials. Never invent personal balances, trades, or current prices. You may be uncertain about public facts; do not make them up. Never execute financial transactions.",
        tools: [{ type: "function", name: "ask_g_finances", description: "Get authenticated, read-only answers about signed-in StalkMoney financial data; no account numbers required.", parameters: { type: "object", properties: { question: { type: "string" } }, required: ["question"], additionalProperties: false } }],
      } }));
    };
    sock.onmessage = e => { if (!active.current || ws.current !== sock) return; try { handlePacket(JSON.parse(e.data as string) as VoiceEvent, sock); } catch { /* malformed event */ } };
    sock.onerror = () => { if (active.current && ws.current === sock) setStatus("Nemotron WebSocket encountered an error."); };
    sock.onclose = () => { if (!active.current || ws.current !== sock) return; connected.current = false; setPhase("error"); setError("Nemotron disconnected. Check its server at 127.0.0.1:8080."); shutdown(); };
  }
  function micPacket(buf: ArrayBuffer) {
    if (!active.current) return;
    if (mutedRef.current) {
      if (connected.current && ws.current?.readyState === WebSocket.OPEN && ws.current.bufferedAmount < 128000)
        ws.current.send(new ArrayBuffer(buf.byteLength));
      return;
    }
    const now = performance.now();
    const power = rms(buf);
    micHistory.current.push(buf);
    if (micHistory.current.length > 25) micHistory.current.shift();
    if (!connected.current || ws.current?.readyState !== WebSocket.OPEN) {
      if (collectingBarge.current) { pending.current.push(buf); if (pending.current.length > 30) pending.current.shift(); }
      return;
    }
    if (ws.current.bufferedAmount > 128000) return;
    const locked = outputActive.current || sources.current.size > 0;
    const result = gate.current.inspect(power, now, locked, autoRef.current, outputRMS.current, outputStartedAt.current);
    if (result.interrupted) {
      // Send user speech pre-roll after new socket session.update, never stale assistant output.
      recovery("You interrupted G.", true); return;
    }
    if (result.authorized && !locked) setPhaseIf("hearing");
    ws.current.send(result.sendInput ? buf : new ArrayBuffer(buf.byteLength));
  }
  useEffect(() => {
    active.current = true;
    let canceled = false;
    const onEscape = (e: KeyboardEvent) => { if (e.key === "Escape") { shutdown(); onClose(); } };
    const onHidden = () => { if (document.hidden) { shutdown(); onClose(); } };
    document.addEventListener("keydown", onEscape);
    document.addEventListener("visibilitychange", onHidden);
    async function init() {
      try {
        if (!["127.0.0.1", "localhost"].includes(window.location.hostname)) throw new Error("Local Nemotron mode only works from this computer's localhost.");
        if (!navigator.mediaDevices?.getUserMedia || !window.AudioWorkletNode) throw new Error("Microphone and AudioWorklet are required.");
        const media = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
        if (canceled) { media.getTracks().forEach(t => t.stop()); return; }
        stream.current = media;
        let ctx: AudioContext;
        try { ctx = new AudioContext({ latencyHint: "interactive", sampleRate: 24000 }); }
        catch { ctx = new AudioContext({ latencyHint: "interactive" }); }
        if (ctx.sampleRate < 16000 || ctx.sampleRate > 48000) throw new Error("Unsupported microphone sample rate.");
        audioCtx.current = ctx;
        await ctx.audioWorklet.addModule("/worklets/ginfinity-pcm-capture.js");
        if (canceled) return;
        await ctx.resume();
        if (canceled) return;
        const node = new AudioWorkletNode(ctx, "ginfinity-pcm-capture", { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] });
        worklet.current = node;
        const source = ctx.createMediaStreamSource(media); micSource.current = source;
        const gain = ctx.createGain(); gain.gain.value = 0; sink.current = gain;
        source.connect(node); node.connect(gain).connect(ctx.destination);
        node.port.onmessage = (e: MessageEvent<ArrayBuffer>) => micPacket(e.data);
        connectSocket();
        watchdog.current = setInterval(() => {
          if (!active.current) return;
          if (connectingSince.current && !connected.current && performance.now() - connectingSince.current > 12000) {
            connectingSince.current = 0; setPhase("error");
            setError("Nemotron connection timed out. Verify the server on port 8080 and refresh.");
            shutdown(); return;
          }
          if (outputActive.current && sources.current.size === 0 && hasPlayedAudio.current && performance.now() - lastAudioPacketAt.current > 1200) finishTurn();
        }, 280);
      } catch (e) {
        if (!canceled) { setError(e instanceof Error ? e.message : "Could not initialize microphone."); setPhase("error"); shutdown(); }
      }
    }
    void init();
    return () => { canceled = true; document.removeEventListener("keydown", onEscape); document.removeEventListener("visibilitychange", onHidden); shutdown(); };
    // Session lifecycle is bound to a mounted voice dialog, with guarded socket ownership.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  function toggleMute() {
    mutedRef.current = !mutedRef.current;
    stream.current?.getAudioTracks().forEach(track => { track.enabled = !mutedRef.current; });
    worklet.current?.port.postMessage({ type: "mute", value: mutedRef.current });
    setMuted(mutedRef.current);
    setPhaseIf(mutedRef.current ? "muted" : "listening");
  }
  function testSpeakers() {
    const ctx = audioCtx.current;
    if (!ctx || ctx.state === "closed") return;
    void ctx.resume().then(() => {
      const oscillator = ctx.createOscillator(); const gain = ctx.createGain();
      gain.gain.value = 0.06; oscillator.frequency.value = 550;
      oscillator.connect(gain).connect(ctx.destination);
      oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
      oscillator.start(); oscillator.stop(ctx.currentTime + 0.2);
    });
  }
  const labels: Record<Phase, string> = {
    connecting: "Connecting to local G Voice…", listening: "G is listening", hearing: "Listening to you…",
    thinking: "G is thinking", speaking: "G is speaking", muted: "Microphone muted", error: "Local voice needs attention",
  };
  return <div className="gi-voice-overlay" role="dialog" aria-modal="true" aria-label="Nemotron local voice">
    <div className="gi-voice-panel">
      <div className="gi-voice-overlay-top">
        <div className="gi-voice-mode-title"><Sparkles size={19}/> G Voice</div>
        <button className="gi-voice-icon-btn" type="button" aria-label="Close voice" onClick={() => { shutdown(); onClose(); }}><X size={20}/></button>
      </div>
      <div className="gi-voice-conversation" aria-live="polite">
        <span className="gi-voice-eyebrow">ON-DEVICE · NVIDIA NEMOTRON · STABLE TURN CONTROL</span>
        <div className={`gi-voice-orb gi-voice-${phase}`} style={{ "--gi-voice-level": phase === "hearing" ? 0.8 : 0.1 } as CSSProperties} aria-hidden="true"><div className="gi-voice-orb-core"><span>∞</span></div></div>
        <h2>{labels[phase]}</h2>
        <p className="gi-voice-hint">{phase === "speaking" ? "G's microphone input is echo-gated during speech." : phase === "error" ? "You can switch to original local voice without changing your data." : "One answer per question. G listens again automatically when a reply ends."}</p>
        {error && <div className="gi-voice-overlay-error" role="alert">{error}</div>}
        <div className="gi-voice-caption">{heard && <p><strong>You</strong> {heard}</p>}{answered && <p><strong>G</strong> {answered.slice(0, 600)}</p>}</div>
        <p className="gi-voice-hint" style={{ fontSize: 12 }}>{status}</p>
        {latency !== null && <span className="gi-v121-latency">Speech stop to first audio: ~{latency} ms (approx.)</span>}
        <p className="gi-voice-hint" style={{ fontSize: 12 }}>Audio packets: received {metrics.recv} · played {metrics.played} · ignored {metrics.ignored} · session recoveries {metrics.resets}</p>
      </div>
      <div className="gi-voice-overlay-controls" style={{ flexWrap: "wrap" }}>
        <button className="gi-voice-secondary-action" type="button" onClick={testSpeakers}>Test speakers</button>
        {phase === "error" ? <button className="gi-voice-secondary-action" type="button" onClick={() => { shutdown(); onLocal(); }}>Use original local voice</button> : <>
          <button className="gi-voice-secondary-action" type="button" disabled={phase === "connecting"} onClick={() => recovery("You stopped G's reply.", false, true)}>Interrupt G</button>
          <button className="gi-voice-secondary-action" type="button" onClick={() => { autoRef.current = !autoRef.current; setAutoInterrupt(autoRef.current); }} aria-pressed={autoInterrupt} title="Only recommended with headphones, because laptop speakers can be mistaken for your voice.">Auto-interrupt {autoInterrupt ? "On" : "Off"}</button>
          <button className="gi-voice-secondary-action" type="button" disabled={phase === "connecting"} onClick={toggleMute}><span>{muted ? <MicOff size={19}/> : <Mic size={19}/>}</span> {muted ? "Unmute" : "Mute"}</button>
        </>}
        <button className="gi-voice-end-action" type="button" onClick={() => { shutdown(); onClose(); }}><Square size={15} fill="currentColor"/> End</button>
      </div>
      <p className="gi-voice-privacy"><Headphones size={14}/> Audio stays on this device · Auto-interrupt is for headphones · Financial access is read-only</p>
    </div>
  </div>;
}
