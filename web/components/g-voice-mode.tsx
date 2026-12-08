"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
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

const RMS_THRESHOLD = 0.022;
const MIN_SPEECH_MS = 350;
const END_SILENCE_MS = 1050;
const MAX_TURN_MS = 18000;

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

export default function GVoiceMode({ onClose, onAsk }: VoiceProps) {
  const [phase, setPhase] = useState<VoicePhase>("permission");
  const [muted, setMuted] = useState(false);
  const [level, setLevel] = useState(0);
  const [error, setError] = useState("");
  const [heard, setHeard] = useState("");
  const [answered, setAnswered] = useState("");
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
    if (blob.size < 350) { startListening(); return; }
    const mime = blob.type.split(";", 1)[0];
    const extension = mime === "audio/mp4" ? "m4a" : mime === "audio/ogg" ? "ogg" : "webm";
    const form = new FormData();
    form.append("file", blob, `g-voice.${extension}`);
    try {
      const result = await request<{ text: string }>("/api/g/transcribe", { method: "POST", body: form });
      if (!activeRef.current) return;
      if (mutedRef.current) { changePhase("muted"); return; }
      const question = result.text.trim().slice(0, 600);
      if (!question) { startListening(); return; }
      setHeard(question);
      changePhase("thinking");
      const answer = await onAskRef.current(question);
      if (!activeRef.current) return;
      if (!answer) {
        setError("G couldn't answer. Check the chat or try again.");
        changePhase("error");
        return;
      }
      setAnswered(answer.replace(/\*\*/g, ""));
      if (mutedRef.current) { changePhase("muted"); return; }
      speakAnswer(answer);
    } catch (exc) {
      if (!activeRef.current) return;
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

  function speakAnswer(text: string) {
    if (!activeRef.current) return;
    if (!("speechSynthesis" in window)) {
      setError("Spoken replies aren't supported in this browser. Conversation remains available in chat.");
      startListening();
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text.replace(/\*\*/g, ""));
    utterance.lang = "en-US";
    utterance.rate = 1;
    utterance.onend = () => {
      if (activeRef.current && phaseRef.current === "speaking") startListening();
    };
    utterance.onerror = () => {
      if (activeRef.current && phaseRef.current === "speaking") {
        setError("Audio playback was unavailable. G's answer is visible in your chat.");
        startListening();
      }
    };
    changePhase("speaking");
    window.speechSynthesis.speak(utterance);
  }

  function monitorAudio() {
    if (!activeRef.current) return;
    const analyser = analyserRef.current;
    if (analyser && !mutedRef.current && (phaseRef.current === "listening" || phaseRef.current === "hearing")) {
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
      if (rms > RMS_THRESHOLD) {
        if (!speechRef.current) {
          speechRef.current = true;
          speechStartRef.current = now;
        }
        quietSinceRef.current = 0;
        if (phaseRef.current !== "hearing") changePhase("hearing");
      } else if (speechRef.current) {
        if (!quietSinceRef.current) quietSinceRef.current = now;
        if ((now - quietSinceRef.current > END_SILENCE_MS) &&
            (quietSinceRef.current - speechStartRef.current > MIN_SPEECH_MS)) {
          endTurn();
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
    changePhase("transcribing");
    recorder.stop();
  }

  function stopSession() {
    activeRef.current = false;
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
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  }

  function closeMode() {
    stopSession();
    closeRef.current();
  }

  function toggleMute() {
    const next = !mutedRef.current;
    mutedRef.current = next;
    setMuted(next);
    streamRef.current?.getAudioTracks().forEach(track => { track.enabled = !next; });
    if (next) {
      const recorder = recorderRef.current;
      recorderRef.current = null;
      if (recorder?.state === "recording") recorder.stop();
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
      changePhase("muted");
      setLevel(0);
    } else if (phaseRef.current === "muted") {
      startListening();
    }
  }

  function interruptAndListen() {
    if (phaseRef.current !== "speaking") return;
    changePhase("listening");
    window.speechSynthesis.cancel();
    startListening();
  }

  useEffect(() => {
    activeRef.current = true;
    let cancelled = false;
    const onVisibility = () => {
      if (!document.hidden || !activeRef.current || mutedRef.current) return;
      // Never leave the mic recording when the user switches tabs.
      mutedRef.current = true;
      setMuted(true);
      streamRef.current?.getAudioTracks().forEach(track => { track.enabled = false; });
      const recorder = recorderRef.current;
      recorderRef.current = null;
      if (recorder?.state === "recording") recorder.stop();
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
      changePhase("muted");
      setLevel(0);
    };
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeRef.current();
    };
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
          <button ref={closeButtonRef} type="button" className="gi-voice-icon-btn" onClick={closeMode} aria-label="Close voice mode" title="End voice conversation"><X size={20}/></button>
        </div>
        <div className="gi-voice-conversation" aria-live="polite">
          <span className="gi-voice-eyebrow">YOUR PRIVATE FINANCIAL ASSISTANT</span>
          <div className={`gi-voice-orb gi-voice-${phase}`} style={{ "--gi-voice-level": level } as CSSProperties} aria-hidden="true">
            <div className="gi-voice-orb-core"><span>∞</span></div>
          </div>
          <h2>{phrase(phase)}</h2>
          <p className="gi-voice-hint">
            {phase === "listening" || phase === "hearing" ? "Speak naturally. G will respond when you finish." :
             phase === "transcribing" || phase === "thinking" ? "Processing your question locally." :
             phase === "speaking" ? "G is answering aloud. Tap Interrupt to speak." :
             phase === "muted" ? "Unmute to continue talking to G." :
             phase === "error" ? "You can retry or return to the chat." :
             "Allow microphone access to start."}
          </p>
          {error && <div className="gi-voice-overlay-error" role="alert">{error}</div>}
          <div className="gi-voice-caption" aria-live="polite">
            {heard && <p><strong>You</strong> {heard}</p>}
            {answered && <p><strong>G</strong> {answered.slice(0, 300)}{answered.length > 300 ? "…" : ""}</p>}
          </div>
        </div>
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
        <p className="gi-voice-privacy"><Headphones size={14}/> Local Whisper transcription · Browser voice replies · No recording history stored</p>
      </div>
    </div>
  );
}
