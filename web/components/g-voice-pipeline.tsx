"use client";

import { useEffect, useRef, useState, type CSSProperties, type ChangeEvent } from "react";
import { ArrowDownLeft, Headphones, Mic, MicOff, RotateCcw, Sparkles, Square, X } from "lucide-react";
import { request } from "@/lib/api";

// Local turn-by-turn voice conversation. Browser VAD controls short recordings;
// audio is sent to the authenticated, local FastAPI Whisper endpoint and is not
// persisted by StalkMoney. Responses use the browser's built-in speech synthesis.
type VoicePhase = "permission" | "listening" | "hearing" | "transcribing" | "thinking" | "speaking" | "muted" | "error";
type VoiceProps = {
  onClose: () => void;
  onAsk: (question: string) => Promise<string | null>;
};

// Browser VAD assists Whisper; do not confuse an RMS threshold with full ASR.
const RMS_THRESHOLD = 0.017;
const MIN_SPEECH_MS = 300;
const FAST_END_SILENCE_MS = 680;
const TURBO_LONG_END_SILENCE_MS = 460;
const TURBO_SHORT_END_SILENCE_MS = 610;
const BALANCED_END_SILENCE_MS = 900;
const MAX_NEURAL_TTS_WAIT_MS = 6000;
const MAX_TURN_MS = 18000;
const MIC_TAIL_GUARD_MS = 440;
const SPEECH_CONFIRM_FRAMES = 5;

type VoiceExchange = { id: number; question: string; answer: string };
type StageTiming = { whisperMs: number; aiMs: number; speechMs: number; totalMs: number };
type NeuralStatus = { neural_available: boolean; provider?: string };
type Pace = "turbo" | "fast" | "balanced";

function readableAnswer(text: string): string {
  // Preserve numbers and names, but avoid reading Markdown delimiters aloud.
  return text.replace(/```[\s\S]*?```/g, "I've placed the code in the chat.")
    .replace(/\[([^\]]+)\]\(https?:\/\/[^)]+\)/g, "$1")
    .replace(/(^|\n)#{1,6}\s+/g, "$1")
    .replace(/\*\*|__|`/g, "")
    .replace(/(^|\n)\s*[-*]\s+/g, "$1")
    .replace(/\s+/g, " ").trim().slice(0, 1000);
}

function phrase(phase: VoicePhase): string {
  switch (phase) {
    case "permission": return "Connecting microphone…";
    case "listening": return "Listening";
    case "hearing": return "I'm listening…";
    case "transcribing": return "Understanding your words…";
    case "thinking": return "G is thinking…";
    case "speaking": return "G is speaking";
    case "muted": return "Microphone muted";
    case "error": return "Voice mode needs attention";
  }
}

export default function GVoicePipeline({ onClose, onAsk, onChooseModes }: VoiceProps & { onChooseModes: () => void }) {
  const [phase, setPhase] = useState<VoicePhase>("permission");
  const [voice, setVoice] = useState<"am_michael" | "am_adam" | "af_heart" | "af_bella">("am_michael");
  const [speechEngine, setSpeechEngine] = useState("Checking local speech engine…");
  const neuralAvailableRef = useRef(false);
  const [pace, setPace] = useState<Pace>("fast");
  const paceRef = useRef<Pace>("fast");
  const [timing, setTiming] = useState<StageTiming | null>(null);
  const voiceRef = useRef<"am_michael" | "am_adam" | "af_heart" | "af_bella">("am_michael");
  const playerRef = useRef<AudioBufferSourceNode | null>(null);
  const speechVersion = useRef(0);
  const [muted, setMuted] = useState(false);
  const [level, setLevel] = useState(0);
  const [error, setError] = useState("");
  const [heard, setHeard] = useState("");
  const [answered, setAnswered] = useState("");
  const [history, setHistory] = useState<VoiceExchange[]>([]);
  const exchangeId = useRef(0);
  const turnNonce = useRef(0);
  const [headphoneBarge, setHeadphoneBarge] = useState(false);
  const headphoneBargeRef = useRef(false);
  const playbackBeganAt = useRef(0);
  const bargeFrames = useRef(0);
  const reListenTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const noiseFloorRef = useRef(0.008);
  const consecutiveLoudRef = useRef(0);
  const lastLoudRef = useRef(0);
  // Actual last detected syllable, not the time the request is uploaded.
  const questionEndedAtRef = useRef(0);
  const activeRef = useRef(false);
  const mutedRef = useRef(false);
  const phaseRef = useRef<VoicePhase>("permission");
  const streamRef = useRef<MediaStream | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const speechRef = useRef(false);
  const speechStartRef = useRef(0);
  const quietSinceRef = useRef(0);
  const turnStartedRef = useRef(0);
  const animationRef = useRef(0);
  const lastUiFrameRef = useRef(0);
  const onAskRef = useRef(onAsk);
  const closeRef = useRef(onClose);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  // Keep the newest chat callback without reinitializing the microphone.
  useEffect(() => { onAskRef.current = onAsk; }, [onAsk]);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);

  function changePhase(next: VoicePhase) {
    phaseRef.current = next;
    if (activeRef.current) setPhase(next);
  }

  function audioFormat() {
    if (typeof MediaRecorder === "undefined") return undefined;
    return ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"]
      .find(type => MediaRecorder.isTypeSupported(type));
  }

  function startListening() {
    if (!activeRef.current || mutedRef.current) {
      if (mutedRef.current) changePhase("muted");
      return;
    }
    if (!streamRef.current || recorderRef.current?.state === "recording") return;
    setError("");
    setLevel(0);
    chunksRef.current = [];
    speechRef.current = false;
    speechStartRef.current = 0;
    quietSinceRef.current = 0;
    consecutiveLoudRef.current = 0;
    lastLoudRef.current = 0;
    questionEndedAtRef.current = 0;
    if (reListenTimer.current) { clearTimeout(reListenTimer.current); reListenTimer.current = null; }
    turnStartedRef.current = performance.now();
    try {
      const format = audioFormat();
      const recorder = format
        ? new MediaRecorder(streamRef.current, { mimeType: format })
        : new MediaRecorder(streamRef.current);
      recorderRef.current = recorder;
      recorder.ondataavailable = event => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onerror = () => {
        recorderRef.current = null;
        if (recorder.state === "recording") recorder.stop();
        if (activeRef.current) {
          setError("Your microphone stopped recording. Check browser permissions.");
          changePhase("error");
        }
      };
      recorder.onstop = () => {
        // Close, mute and manual interruption discard the partial recording.
        if (!activeRef.current || mutedRef.current || phaseRef.current !== "transcribing") {
          chunksRef.current = [];
          return;
        }
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        chunksRef.current = [];
        void processVoice(blob);
      };
      recorder.start(250);
      changePhase("listening");
    } catch {
      setError("Couldn't start recording. Try another browser microphone.");
      changePhase("error");
    }
  }

  async function processVoice(blob: Blob) {
    if (!activeRef.current || mutedRef.current) return;
    const currentTurn = ++turnNonce.current;
    if (blob.size < 350) { startListening(); return; }
    const mime = blob.type.split(";", 1)[0];
    const extension = mime === "audio/mp4" ? "m4a" : mime === "audio/ogg" ? "ogg" : "webm";
    const form = new FormData();
    form.append("file", blob, `g-voice.${extension}`);
    try {
      const turnAt = performance.now();
      // This includes the user's post-speech pause, recorder stop and upload.
      // Existing versions displayed only time AFTER the upload began.
      const userFinishedAt = questionEndedAtRef.current > 0 && questionEndedAtRef.current <= turnAt
        ? questionEndedAtRef.current : turnAt;
      const result = await request<{ text: string }>("/api/g/transcribe", { method: "POST", body: form });
      const whisperMs = performance.now() - turnAt;
      if (!activeRef.current || currentTurn !== turnNonce.current) return;
      if (mutedRef.current) { changePhase("muted"); return; }
      const question = result.text.trim().slice(0, 600);
      if (!question) { startListening(); return; }
      setHeard(question);
      const id = ++exchangeId.current;
      setHistory(previous => [...previous, { id, question, answer: "" }].slice(-8));
      changePhase("thinking");
      const aiAt = performance.now();
      const answer = await onAskRef.current(question);
      const aiMs = performance.now() - aiAt;
      if (!activeRef.current || currentTurn !== turnNonce.current) return;
      if (!answer) {
        setError("G couldn't answer. Check the chat or try again.");
        changePhase("error");
        return;
      }
      const clean = readableAnswer(answer);
      setAnswered(clean);
      setHistory(previous => previous.map(exchange => exchange.id === id ? { ...exchange, answer: clean } : exchange));
      if (mutedRef.current) { changePhase("muted"); return; }
      void speakAnswer(answer, { whisperMs, aiMs, startAt: userFinishedAt });
    } catch (exc) {
      if (!activeRef.current || currentTurn !== turnNonce.current) return;
      // A quiet/indistinct recording isn't fatal; just continue listening.
      const message = exc instanceof Error ? exc.message : "Audio transcription failed.";
      if (/no speech detected/i.test(message)) {
        startListening();
      } else {
        setError(message);
        changePhase("error");
      }
    }
  }

  async function speakAnswer(text: string, metrics: { whisperMs: number; aiMs: number; startAt: number }) {
    if (!activeRef.current) return;
    const generation = ++speechVersion.current;
    const clean = readableAnswer(text);
    const speechAt = performance.now();
    let didRecordTiming = false;
    const recordTiming = () => {
      if (!didRecordTiming && activeRef.current && speechVersion.current === generation) {
        didRecordTiming = true;
        setTiming({ whisperMs: metrics.whisperMs, aiMs: metrics.aiMs,
          speechMs: performance.now() - speechAt, totalMs: performance.now() - metrics.startAt });
      }
    };
    // Kokoro status is checked once on opening. Do not POST to a known-disabled
    // endpoint every turn and wait for an avoidable 503 before browser speech.
    if (neuralAvailableRef.current) {
      const controller = new AbortController();
      let exceededBudget = false;
      const timeout = setTimeout(() => { exceededBudget = true; controller.abort(); }, MAX_NEURAL_TTS_WAIT_MS);
      try {
        const result = await request<{ audio_base64: string }>("/api/g/tts", {
          method: "POST", body: JSON.stringify({ text: clean, voice: voiceRef.current }),
          signal: controller.signal,
        });
        if (!activeRef.current || speechVersion.current !== generation || mutedRef.current) return;
        const ctx = contextRef.current;
        if (!ctx || ctx.state === "closed") throw new Error("Audio device unavailable");
        await ctx.resume();
        const bytes = Uint8Array.from(atob(result.audio_base64), c => c.charCodeAt(0));
        const raw = new ArrayBuffer(bytes.length);
        new Uint8Array(raw).set(bytes);
        const audio = await ctx.decodeAudioData(raw);
        if (!activeRef.current || speechVersion.current !== generation || mutedRef.current) return;
        const source = ctx.createBufferSource();
        source.buffer = audio;
        source.connect(ctx.destination);
        playerRef.current = source;
        source.onended = () => {
          if (playerRef.current === source) playerRef.current = null;
          source.disconnect();
          if (activeRef.current && speechVersion.current === generation && phaseRef.current === "speaking") resumeAfterSpeech();
        };
        setSpeechEngine("Local Kokoro neural voice");
        changePhase("speaking");
        playbackBeganAt.current = performance.now();
        bargeFrames.current = 0;
        recordTiming();
        source.start(0);
        return;
      } catch {
        if (!activeRef.current || speechVersion.current !== generation || mutedRef.current) return;
        // Avoid waiting for a repeatedly slow Kokoro service on every question.
        // Opening a new voice session rechecks availability.
        if (exceededBudget) neuralAvailableRef.current = false;
      } finally {
        clearTimeout(timeout);
      }
    }
    if (!activeRef.current || speechVersion.current !== generation || mutedRef.current) return;
    if (!("speechSynthesis" in window)) {
      setError("Speech playback is unavailable in this browser; the answer remains in the G AI chat.");
      startListening();
      return;
    }
    setSpeechEngine(neuralAvailableRef.current ? "Browser voice · neural speech timed out" : "Browser voice · neural speech not enabled");
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(clean);
    const choices = window.speechSynthesis.getVoices();
    const male = voiceRef.current.startsWith("am_");
    const namePreference = male ? /microsoft (guy|david|mark)|google uk english male|daniel|alex/i
      : /microsoft (aria|zira)|google us english|samantha|victoria/i;
    const chosen = choices.find(v => namePreference.test(v.name)) || choices.find(v => v.lang.toLowerCase().startsWith("en"));
    if (chosen) utterance.voice = chosen;
    utterance.lang = "en-US";
    utterance.rate = paceRef.current === "turbo" ? 1.12 : 1.05;
    utterance.onstart = () => {
      if (activeRef.current && speechVersion.current === generation) recordTiming();
    };
    utterance.onend = () => {
      if (activeRef.current && speechVersion.current === generation && phaseRef.current === "speaking") resumeAfterSpeech();
    };
    utterance.onerror = () => {
      if (activeRef.current && speechVersion.current === generation && phaseRef.current === "speaking") resumeAfterSpeech();
    };
    changePhase("speaking");
    playbackBeganAt.current = performance.now();
    bargeFrames.current = 0;
    // Fallback to a timestamp if a browser fails to fire onstart.
    // This never delays speaking and is generation-guarded.
    window.speechSynthesis.speak(utterance);
    setTimeout(() => {
      if (activeRef.current && speechVersion.current === generation && phaseRef.current === "speaking")
        recordTiming();
    }, 1200);
  }

  function resumeAfterSpeech() {
    // Block speaker tail/echo after playback before arming a fresh recording.
    changePhase("listening");
    playbackBeganAt.current = 0;
    bargeFrames.current = 0;
    if (reListenTimer.current) clearTimeout(reListenTimer.current);
    reListenTimer.current = setTimeout(() => {
      reListenTimer.current = null;
      if (activeRef.current && !mutedRef.current && phaseRef.current === "listening") startListening();
    }, headphoneBargeRef.current ? 260 : MIC_TAIL_GUARD_MS);
  }

  function stopSpeech() {
    ++speechVersion.current;
    const source = playerRef.current;
    playerRef.current = null;
    if (source) { source.onended = null; try { source.stop(0); } catch { /* already ended */ } source.disconnect(); }
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  }

  function monitorAudio() {
    if (!activeRef.current) return;
    const analyser = analyserRef.current;
    // Optional headphone-only auto interruption. Never enable it by default on speakers.
    if (analyser && headphoneBargeRef.current && !mutedRef.current && phaseRef.current === "speaking" &&
        performance.now() - playbackBeganAt.current > 800) {
      const bargeSamples = new Uint8Array(analyser.fftSize);
      analyser.getByteTimeDomainData(bargeSamples);
      let bargePower = 0;
      for (const sample of bargeSamples) { const amp = (sample - 128) / 128; bargePower += amp * amp; }
      const level = Math.sqrt(bargePower / bargeSamples.length);
      if (level > Math.max(0.085, noiseFloorRef.current * 7)) bargeFrames.current++;
      else bargeFrames.current = Math.max(0, bargeFrames.current - 2);
      if (bargeFrames.current > 24) { bargeFrames.current = 0; interruptAndListen(); }
    }
    if (analyser && recorderRef.current?.state === "recording" && !mutedRef.current &&
        (phaseRef.current === "listening" || phaseRef.current === "hearing")) {
      const signal = new Uint8Array(analyser.fftSize);
      analyser.getByteTimeDomainData(signal);
      let sum = 0;
      for (const sample of signal) {
        const amp = (sample - 128) / 128;
        sum += amp * amp;
      }
      const rms = Math.sqrt(sum / signal.length);
      const now = performance.now();
      if (now - lastUiFrameRef.current > 90) {
        lastUiFrameRef.current = now;
        setLevel(Math.min(1, rms * 7));
      }
      // Slowly learn ambient microphone energy only while no speech is confirmed.
      if (!speechRef.current && rms < 0.045)
        noiseFloorRef.current = Math.max(0.004, Math.min(0.03, noiseFloorRef.current * 0.992 + rms * 0.008));
      const threshold = Math.max(RMS_THRESHOLD, noiseFloorRef.current * 2.6);
      if (rms > threshold) {
        consecutiveLoudRef.current++;
        lastLoudRef.current = now;
        quietSinceRef.current = 0;
        if (!speechRef.current && consecutiveLoudRef.current >= SPEECH_CONFIRM_FRAMES) {
          speechRef.current = true;
          speechStartRef.current = now - 120;
          changePhase("hearing");
        }
      } else {
        consecutiveLoudRef.current = 0;
        if (speechRef.current) {
          if (!quietSinceRef.current) quietSinceRef.current = now;
          // Any confirmed utterance must eventually close, even a one-word reply.
          // Turbo only: end longer questions sooner, retain more silence for
          // one-word replies to avoid cutting off a hesitant speaker.
          const quietBudget = paceRef.current === "turbo"
            ? (now - speechStartRef.current < 850 ? TURBO_SHORT_END_SILENCE_MS : TURBO_LONG_END_SILENCE_MS)
            : paceRef.current === "fast" ? FAST_END_SILENCE_MS : BALANCED_END_SILENCE_MS;
          if (now - quietSinceRef.current > quietBudget) endTurn();
        }
      }
      if (now - turnStartedRef.current >= MAX_TURN_MS) {
        // If no voice has been heard, discard this chunk and keep listening.
        // Otherwise send the captured turn for transcription.
        if (speechRef.current && now - speechStartRef.current > MIN_SPEECH_MS) {
          endTurn();
        } else {
          const old = recorderRef.current;
          recorderRef.current = null;
          if (old?.state === "recording") old.stop();
          startListening();
        }
      }
    }
    animationRef.current = requestAnimationFrame(monitorAudio);
  }

  function endTurn() {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state !== "recording") return;
    recorderRef.current = null;
    questionEndedAtRef.current = lastLoudRef.current || performance.now();
    changePhase("transcribing");
    recorder.stop();
  }

  function stopSession() {
    activeRef.current = false;
    ++turnNonce.current;
    if (reListenTimer.current) { clearTimeout(reListenTimer.current); reListenTimer.current = null; }
    stopSpeech();
    mutedRef.current = false;
    cancelAnimationFrame(animationRef.current);
    const recorder = recorderRef.current;
    recorderRef.current = null;
    if (recorder?.state === "recording") recorder.stop();
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
    void contextRef.current?.close();
    contextRef.current = null;
    analyserRef.current = null;
  }

  function closeMode() {
    stopSession();
    closeRef.current();
  }

  function toggleMute() {
    const next = !mutedRef.current;
    if (next) ++turnNonce.current;
    if (reListenTimer.current) { clearTimeout(reListenTimer.current); reListenTimer.current = null; }
    mutedRef.current = next;
    setMuted(next);
    streamRef.current?.getAudioTracks().forEach(track => { track.enabled = !next; });
    if (next) {
      const recorder = recorderRef.current;
      recorderRef.current = null;
      if (recorder?.state === "recording") recorder.stop();
      stopSpeech();
      changePhase("muted");
      setLevel(0);
    } else if (phaseRef.current === "muted") {
      startListening();
    }
  }

  function interruptAndListen() {
    if (phaseRef.current !== "speaking") return;
    changePhase("listening");
    stopSpeech();
    playbackBeganAt.current = 0;
    bargeFrames.current = 0;
    startListening();
  }

  useEffect(() => {
    activeRef.current = true;
    let cancelled = false;
    const onVisibility = () => {
      if (!document.hidden || !activeRef.current || mutedRef.current) return;
      ++turnNonce.current;
      // Never leave the mic recording when the user switches tabs.
      mutedRef.current = true;
      setMuted(true);
      streamRef.current?.getAudioTracks().forEach(track => { track.enabled = false; });
      const recorder = recorderRef.current;
      recorderRef.current = null;
      if (recorder?.state === "recording") recorder.stop();
      stopSpeech();
      changePhase("muted");
      setLevel(0);
    };
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeMode();
    };
    // Asynchronous capability check; never blocks the microphone startup.
    // If unsupported or slow, browser TTS is ready without an error round trip.
    request<NeuralStatus>("/api/g/tts/status")
      .then(status => {
        if (!cancelled && activeRef.current) {
          neuralAvailableRef.current = status.neural_available === true;
          setSpeechEngine(status.neural_available ? "Local Kokoro available" : "Fast browser speech ready");
        }
      })
      .catch(() => {
        if (!cancelled && activeRef.current) {
          neuralAvailableRef.current = false;
          setSpeechEngine("Fast browser speech ready");
        }
      });
    if ("speechSynthesis" in window) window.speechSynthesis.getVoices();
    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
        setError("Voice mode requires a supported browser with microphone access on localhost or HTTPS.");
        changePhase("error");
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
        if (cancelled || !activeRef.current) { stream.getTracks().forEach(track => track.stop()); return; }
        streamRef.current = stream;
        const context = new AudioContext();
        contextRef.current = context;
        const source = context.createMediaStreamSource(stream);
        const analyser = context.createAnalyser();
        analyser.fftSize = 1024;
        analyser.smoothingTimeConstant = 0.25;
        source.connect(analyser);
        analyserRef.current = analyser;
        await context.resume();
        if (cancelled || !activeRef.current) return;
        startListening();
        animationRef.current = requestAnimationFrame(monitorAudio);
      } catch {
        if (cancelled || !activeRef.current) return;
        setError("Can't access the microphone. Allow microphone permission in your browser and try again.");
        changePhase("error");
      }
    };
    document.addEventListener("keydown", onEscape);
    document.addEventListener("visibilitychange", onVisibility);
    closeButtonRef.current?.focus();
    void start();
    return () => {
      cancelled = true;
      document.removeEventListener("keydown", onEscape);
      document.removeEventListener("visibilitychange", onVisibility);
      stopSession();
    };
    // The session deliberately initializes just once per open overlay.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="gi-voice-overlay" role="dialog" aria-modal="true" aria-label="G voice conversation">
      <div className="gi-voice-panel">
        <div className="gi-voice-overlay-top">
          <div className="gi-voice-mode-title"><Sparkles size={19} aria-hidden="true" /> G Voice</div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <button type="button" className="gi-voice-secondary-action" onClick={() => { stopSession(); onChooseModes(); }} style={{ padding: "8px 12px", fontSize: 12 }}>Other voice modes</button>
            <button ref={closeButtonRef} type="button" className="gi-voice-icon-btn" onClick={closeMode} aria-label="Close voice mode" title="End voice conversation"><X size={20}/></button>
          </div>
        </div>
        <div className="gi-voice-conversation" aria-live="polite">
          <span className="gi-voice-eyebrow">ON-DEVICE · WHISPER + QWEN + LOCAL SPEECH</span>
          <div className={`gi-voice-orb gi-voice-${phase}`} style={{ "--gi-voice-level": level } as CSSProperties} aria-hidden="true">
            <div className="gi-voice-orb-core"><span>∞</span></div>
          </div>
          <h2>{phrase(phase)}</h2>
          <p className="gi-voice-hint">
            {phase === "listening" || phase === "hearing" ? "Speak naturally. G will respond when you finish." :
             phase === "transcribing" || phase === "thinking" ? "Processing your question locally." :
             phase === "speaking" ? "G is answering. Say something to interrupt only with headphone interruption enabled, or tap Interrupt." :
             phase === "muted" ? "Unmute to continue talking to G." :
             phase === "error" ? "You can retry or return to the chat." :
             "Allow microphone access to start."}
          </p>
          {error && <div className="gi-voice-overlay-error" role="alert">{error}</div>}
          <div className="gi-voice-caption" aria-live="polite" style={{ maxHeight: 260, overflowY: "auto", textAlign: "left" }}>
            {history.map(exchange => <div key={exchange.id} style={{ paddingBottom: 10, borderBottom: "1px solid #ffffff16", marginBottom: 10 }}>
              <p><strong>You</strong> {exchange.question}</p>
              <p><strong>G</strong> {exchange.answer || "Thinking…"}</p>
            </div>)}
            {history.length === 0 && heard && <p><strong>You</strong> {heard}</p>}
            {history.length === 0 && answered && <p><strong>G</strong> {answered.slice(0, 300)}</p>}
          </div>
        </div>
        <div className="gi-voice-hint" style={{ marginBottom: 12, display: "flex", justifyContent: "center", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <label htmlFor="gi-voice-pipeline-voice">Voice</label>
          <select id="gi-voice-pipeline-voice" value={voice} disabled={phase === "speaking" || phase === "transcribing" || phase === "thinking"}
            onChange={(e: ChangeEvent<HTMLSelectElement>) => { const next = e.target.value as typeof voice; voiceRef.current = next; setVoice(next); }}
            style={{ color: "inherit", background: "#1b1e24", padding: "8px 12px", borderRadius: 10, border: "1px solid #555" }}>
            <option value="am_michael">Male · Michael</option>
            <option value="am_adam">Male · Adam</option>
            <option value="af_heart">Female · Heart</option>
            <option value="af_bella">Female · Bella</option>
          </select>
        </div>
        <div className="gi-voice-hint" style={{ marginBottom: 8, display: "flex", justifyContent: "center", alignItems: "center", gap: 8 }}>
          <label htmlFor="gi-voice-response-pace" style={{ fontSize: 12 }}>Response pace</label>
          <select id="gi-voice-response-pace" value={pace}
            onChange={(e: ChangeEvent<HTMLSelectElement>) => {
              const chosen = e.target.value === "turbo" ? "turbo"
                : e.target.value === "balanced" ? "balanced" : "fast";
              paceRef.current = chosen; setPace(chosen);
            }}
            style={{ color: "inherit", background: "#1b1e24", padding: "7px 10px", borderRadius: 10, border: "1px solid #555" }}>
            <option value="turbo">Turbo · quickest turns (may cut pauses)</option>
            <option value="fast">Fast · shorter pauses</option>
            <option value="balanced">Balanced · allow thinking pauses</option>
          </select>
        </div>
        <p className="gi-voice-hint" style={{ fontSize: 12 }}>{speechEngine} · {history.length} recent voice turns</p>
        {timing && <p className="gi-voice-hint" style={{ fontSize: 12 }} aria-live="polite">
          Last reply began {(timing.totalMs / 1000).toFixed(1)}s after your last words · Whisper {(timing.whisperMs / 1000).toFixed(1)}s · G AI {(timing.aiMs / 1000).toFixed(1)}s · voice {(timing.speechMs / 1000).toFixed(1)}s
        </p>}
        <label className="gi-voice-hint" style={{ fontSize: 12, display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
          <input type="checkbox" checked={headphoneBarge} onChange={(e: ChangeEvent<HTMLInputElement>) => { headphoneBargeRef.current = e.target.checked; setHeadphoneBarge(e.target.checked); bargeFrames.current = 0; }} />
          Allow interruption by speaking (headphones only, experimental)
        </label>
        <div className="gi-voice-overlay-controls">
          {phase === "speaking" ?
            <button type="button" className="gi-voice-secondary-action" onClick={interruptAndListen}><ArrowDownLeft size={18}/> Interrupt</button> :
            <button type="button" className="gi-voice-secondary-action" onClick={toggleMute} aria-pressed={muted} disabled={phase === "permission" || phase === "error" || phase === "thinking" || phase === "transcribing"}>
              {muted ? <MicOff size={19}/> : <Mic size={19}/>} {muted ? "Unmute" : "Mute"}
            </button>}
          {phase === "error" && <button type="button" className="gi-voice-secondary-action" onClick={() => { setError(""); if (streamRef.current) startListening(); else { closeMode(); } }}>
            <RotateCcw size={18}/> {streamRef.current ? "Try again" : "Close & retry"}
          </button>}
          <button type="button" className="gi-voice-end-action" onClick={closeMode}><Square size={15} fill="currentColor"/> End</button>
        </div>
        <p className="gi-voice-privacy"><Headphones size={14}/> Whisper + authenticated G AI · Conversations shown only in this open voice window · No separate voice-history storage</p>
      </div>
    </div>
  );
}
