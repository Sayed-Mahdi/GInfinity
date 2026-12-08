"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Headphones, Mic, MicOff, Sparkles, Square, X, Zap } from "lucide-react";
import { request } from "@/lib/api";
import GVoiceLocal from "@/components/g-voice-mode";
import GVoiceNemotron from "@/components/g-voice-nemotron";
import GVoicePipeline from "@/components/g-voice-pipeline";
import "@/app/g-ai/voice-realtime.css";

type VoiceProps = {
  onClose: () => void;
  onAsk: (question: string) => Promise<string | null>;
};
type VoiceStatus = { available: boolean; engine: string; provider: string; note: string };
type Mode = "checking" | "choose" | "realtime" | "nemotron" | "local" | "pipeline";
type Phase = "connecting" | "listening" | "hearing" | "thinking" | "speaking" | "muted" | "error";

type RealtimeEvent = {
  type?: string;
  transcript?: string;
  delta?: string;
  error?: { message?: string };
  response?: { output?: Array<{ type?: string; name?: string; call_id?: string; arguments?: string }> };
};

export default function GVoiceSmart({ onClose, onAsk }: VoiceProps) {
  const [mode, setMode] = useState<Mode>("pipeline");
  const [status, setStatus] = useState<VoiceStatus | null>(null);
  const [lookupError, setLookupError] = useState("");
  const [nemotronReady, setNemotronReady] = useState(false);

  useEffect(() => {
    let mounted = true;
    fetch("/api/g-voice/nemotron-status", { cache: "no-store" })
      .then(r => r.ok ? r.json() : { ready: false })
      .then((data: { ready?: boolean }) => { if (mounted) setNemotronReady(data.ready === true); })
      .catch(() => { if (mounted) setNemotronReady(false); });
    request<VoiceStatus>("/api/g/voice/status")
      .then(value => { if (mounted) setStatus(value); })
      .catch(() => { if (mounted) setLookupError("Realtime voice isn't installed on the FastAPI backend yet."); });
    return () => { mounted = false; };
  }, []);

  if (mode === "pipeline") return <GVoicePipeline onClose={onClose} onAsk={onAsk} onChooseModes={() => setMode("choose")} />;
  if (mode === "nemotron") return <GVoiceNemotron onClose={onClose} onAsk={onAsk} onLocal={() => setMode("local")} />;
  if (mode === "local") return <GVoiceLocal onClose={onClose} onAsk={onAsk} />;
  if (mode === "realtime") return <GVoiceRealtime onClose={onClose} onAsk={onAsk} onLocal={() => setMode("local")} />;

  return (
    <div className="gi-voice-overlay" role="dialog" aria-modal="true" aria-label="Choose G Voice mode">
      <div className="gi-voice-panel gi-v121-choice-panel">
        <div className="gi-voice-overlay-top">
          <div className="gi-voice-mode-title"><Sparkles size={19} aria-hidden="true" /> G Voice</div>
          <button className="gi-voice-icon-btn" type="button" aria-label="Close voice" onClick={onClose}><X size={20}/></button>
        </div>
        <div className="gi-v121-choice-content">
          <span className="gi-voice-eyebrow">YOUR PRIVATE FINANCIAL ASSISTANT</span>
          <div className="gi-voice-orb gi-voice-listening gi-v121-choice-orb" aria-hidden="true">
            <div className="gi-voice-orb-core"><span>∞</span></div>
          </div>
          <h2>{mode === "checking" ? "Preparing voice…" : "Talk naturally with G"}</h2>
          <p>Choose a stable local assistant, experimental full-duplex Nemotron, or cloud voice.</p>
          {mode === "choose" && <>
            <button type="button" className="gi-v121-primary" onClick={() => setMode("pipeline")}>
              <Zap size={17}/> Start Stable Local Voice · Recommended
            </button>
            <button type="button" className="gi-v121-secondary" disabled={!status?.available} onClick={() => setMode("realtime")}>
              <Zap size={17}/> Start live conversation
            </button>
            <button type="button" className="gi-v121-secondary" disabled={!nemotronReady} onClick={() => setMode("nemotron")}>
              <Zap size={17}/> {nemotronReady ? "Nemotron · Experimental full-duplex" : "Nemotron · Start local server first"}
            </button>
            <button type="button" className="gi-v121-secondary" onClick={() => setMode("local")}>Use original local voice</button>
            <p className="gi-v121-provider-note">Recommended Stable Local Voice separates listening (Whisper), reasoning (your existing G AI / Qwen and financial tools), and speech (Kokoro neural voice when configured, otherwise browser fallback). For reliability, use Interrupt while G speaks; hands-free listening resumes when it finishes. No OpenAI API needed.</p>
            <p className="gi-v121-provider-note">Nemotron uses your local GPU and does not send microphone audio to OpenAI. StalkMoney financial questions use your existing authenticated G AI backend. This localhost mode is for development, not public deployment.</p>
            <p className="gi-v121-provider-note">
              {status?.available
                ? "Cloud mode sends your microphone audio to OpenAI. Relevant StalkMoney answers are sent for speaking; your API key stays on the server. By starting, you agree to this processing."
                : lookupError || "Cloud voice is disabled until you configure the backend. Local mode uses Whisper and browser speech, with manual interruption."}
            </p>
          </>}
        </div>
        <p className="gi-voice-privacy"><Headphones size={14}/> Financial access is read-only · Microphone is stopped on End</p>
      </div>
    </div>
  );
}

function GVoiceRealtime({ onClose, onAsk, onLocal }: VoiceProps & { onLocal: () => void }) {
  const [phase, setPhase] = useState<Phase>("connecting");
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState("");
  const [heard, setHeard] = useState("");
  const [answered, setAnswered] = useState("");
  const [latency, setLatency] = useState<number | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const dcRef = useRef<RTCDataChannel | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const activeRef = useRef(false);
  const onAskRef = useRef(onAsk);
  const phaseRef = useRef<Phase>("connecting");
  const heardAtRef = useRef(0);
  const answeredBufferRef = useRef("");
  const handledCallsRef = useRef(new Set<string>());

  useEffect(() => { onAskRef.current = onAsk; }, [onAsk]);
  function switchPhase(next: Phase) { phaseRef.current = next; if (activeRef.current) setPhase(next); }
  function send(message: object) {
    if (dcRef.current?.readyState === "open") dcRef.current.send(JSON.stringify(message));
  }
  function stop() {
    activeRef.current = false;
    dcRef.current?.close(); dcRef.current = null;
    pcRef.current?.close(); pcRef.current = null;
    streamRef.current?.getTracks().forEach(t => t.stop()); streamRef.current = null;
    if (audioRef.current) { audioRef.current.pause(); audioRef.current.srcObject = null; }
  }
  function toggleMute() {
    if (!streamRef.current) return;
    const next = !muted;
    streamRef.current.getAudioTracks().forEach(track => { track.enabled = !next; });
    setMuted(next);
    switchPhase(next ? "muted" : "listening");
  }
  async function handleTool(call: { name?: string; call_id?: string; arguments?: string }) {
    if (call.name !== "ask_g_finances" || !call.call_id || handledCallsRef.current.has(call.call_id)) return;
    handledCallsRef.current.add(call.call_id);
    switchPhase("thinking");
    let output = "I couldn't read the question. Please try asking again.";
    try {
      const args = JSON.parse(call.arguments || "{}") as { question?: unknown };
      const question = typeof args.question === "string" ? args.question.trim().slice(0, 600) : "";
      if (question) {
        // The existing /api/g/chat endpoint authenticates with Clerk, scopes DB reads
        // to the signed-in user, and does not expose raw database credentials.
        const result = await onAskRef.current(question);
        output = result ? result.slice(0, 9000) : "StalkMoney's private data lookup was unavailable. Ask the user to try again.";
        if (activeRef.current) setAnswered(output);
      }
    } catch {
      output = "The financial lookup failed. Please ask the user to retry.";
    }
    if (!activeRef.current) return;
    send({ type: "conversation.item.create", item: { type: "function_call_output", call_id: call.call_id, output } });
    send({ type: "response.create" });
  }
  function handleMessage(event: MessageEvent<string>) {
    if (!activeRef.current) return;
    let data: RealtimeEvent;
    try { data = JSON.parse(event.data) as RealtimeEvent; } catch { return; }
    switch (data.type) {
      case "input_audio_buffer.speech_started":
        heardAtRef.current = 0;
        answeredBufferRef.current = "";
        switchPhase("hearing");
        break;
      case "input_audio_buffer.speech_stopped":
        heardAtRef.current = performance.now();
        switchPhase("thinking");
        break;
      case "conversation.item.input_audio_transcription.completed":
        if (data.transcript) setHeard(data.transcript.slice(0, 600));
        break;
      case "response.output_audio_transcript.delta":
      case "response.audio_transcript.delta":
        answeredBufferRef.current += data.delta || "";
        setAnswered(answeredBufferRef.current.slice(0, 1500));
        break;
      case "response.output_audio_transcript.done":
      case "response.audio_transcript.done":
        if (data.transcript) setAnswered(data.transcript.slice(0, 1500));
        break;
      case "output_audio_buffer.started":
        if (heardAtRef.current) {
          setLatency(Math.round(performance.now() - heardAtRef.current));
          heardAtRef.current = 0;
        }
        switchPhase("speaking");
        break;
      case "output_audio_buffer.stopped":
      case "output_audio_buffer.cleared":
        switchPhase("listening");
        break;
      case "response.done":
        for (const call of data.response?.output || []) {
          if (call.type === "function_call") void handleTool(call);
        }
        break;
      case "error":
        setError("G couldn't process that turn. Please try again or switch to local voice.");
        break;
    }
  }

  useEffect(() => {
    activeRef.current = true;
    let canceled = false;
    const visibility = () => {
      if (document.hidden) { stop(); onClose(); }
    };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") { stop(); onClose(); } };
    document.addEventListener("visibilitychange", visibility);
    document.addEventListener("keydown", escape);
    async function connect() {
      try {
        if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) {
          throw new Error("A modern browser with microphone access is required.");
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
        if (canceled || !activeRef.current) { stream.getTracks().forEach(t => t.stop()); return; }
        streamRef.current = stream;
        const pc = new RTCPeerConnection();
        pcRef.current = pc;
        for (const track of stream.getAudioTracks()) pc.addTrack(track, stream);
        pc.ontrack = event => {
          if (audioRef.current && activeRef.current) {
            audioRef.current.srcObject = event.streams[0];
            void audioRef.current.play().catch(() => setError("Browser audio playback was blocked. Check your sound permissions."));
          }
        };
        pc.onconnectionstatechange = () => {
          if (pc.connectionState === "failed" && activeRef.current) {
            switchPhase("error"); setError("Realtime audio connection failed. Check network access and retry.");
          }
        };
        const dc = pc.createDataChannel("oai-events");
        dcRef.current = dc;
        dc.onmessage = handleMessage;
        dc.onopen = () => switchPhase("listening");
        dc.onerror = () => { if (activeRef.current) setError("Realtime event connection encountered an error."); };
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        if (!pc.localDescription?.sdp) throw new Error("Could not create an audio connection offer.");
        const answer = await request<{ answer_sdp: string }>("/api/g/voice/offer", {
          method: "POST", body: JSON.stringify({ sdp: pc.localDescription.sdp }),
        });
        if (canceled || !activeRef.current) return;
        await pc.setRemoteDescription({ type: "answer", sdp: answer.answer_sdp });
      } catch (exc) {
        if (!canceled && activeRef.current) {
          stop();
          setError(exc instanceof Error ? exc.message : "Couldn't connect G Voice.");
          // stop sets activeRef=false; force visible error without resuming mic.
          setPhase("error");
        }
      }
    }
    void connect();
    return () => {
      canceled = true;
      document.removeEventListener("visibilitychange", visibility);
      document.removeEventListener("keydown", escape);
      stop();
    };
    // One voice session per mounted dialog. Event handlers use mutable callback refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const titles: Record<Phase, string> = {
    connecting: "Connecting to G…", listening: "G is listening", hearing: "I'm listening…",
    thinking: "G is thinking", speaking: "G is speaking", muted: "Microphone muted",
    error: "Voice connection interrupted",
  };
  return (
    <div className="gi-voice-overlay" role="dialog" aria-modal="true" aria-label="G Voice live conversation">
      <div className="gi-voice-panel">
        <div className="gi-voice-overlay-top">
          <div className="gi-voice-mode-title"><Sparkles size={19} aria-hidden="true"/> G Voice</div>
          <button type="button" className="gi-voice-icon-btn" aria-label="Close conversation" onClick={() => { stop(); onClose(); }}><X size={20}/></button>
        </div>
        <div className="gi-voice-conversation" aria-live="polite">
          <span className="gi-voice-eyebrow">YOUR PRIVATE FINANCIAL ASSISTANT</span>
          <div className={`gi-voice-orb gi-voice-${phase}`} style={{ "--gi-voice-level": phase === "hearing" ? 0.8 : 0.1 } as CSSProperties} aria-hidden="true"><div className="gi-voice-orb-core"><span>∞</span></div></div>
          <h2>{titles[phase]}</h2>
          <p className="gi-voice-hint">
            {phase === "speaking" ? "Speak anytime to interrupt G. No button needed." :
              phase === "hearing" || phase === "listening" ? "Talk naturally. G answers when you finish." :
              phase === "thinking" ? "Checking your question…" :
              phase === "muted" ? "Unmute to continue your conversation." :
              phase === "error" ? "Switch to local voice or end this session." : "Opening a secure live audio session…"}
          </p>
          {error && <div className="gi-voice-overlay-error" role="alert">{error}</div>}
          <div className="gi-voice-caption" aria-live="polite">
            {heard && <p><strong>You</strong> {heard}</p>}
            {answered && <p><strong>G</strong> {answered.slice(0, 500)}{answered.length > 500 ? "…" : ""}</p>}
          </div>
          {latency !== null && phase !== "error" && <span className="gi-v121-latency">Speech-to-audio: {latency} ms (observed)</span>}
        </div>
        <div className="gi-voice-overlay-controls">
          {phase === "error" ? <button className="gi-voice-secondary-action" onClick={() => { stop(); onLocal(); }}>Use local voice</button> :
            <button type="button" className="gi-voice-secondary-action" onClick={toggleMute} disabled={phase === "connecting"} aria-pressed={muted}>
              {muted ? <MicOff size={19}/> : <Mic size={19}/>} {muted ? "Unmute" : "Mute"}
            </button>}
          <button type="button" className="gi-voice-end-action" onClick={() => { stop(); onClose(); }}><Square size={15} fill="currentColor"/> End</button>
        </div>
        <p className="gi-voice-privacy"><Headphones size={14}/> Live cloud audio · Automatic interruptions · StalkMoney read-only financial tools</p>
        <audio ref={audioRef} autoPlay playsInline style={{ display: "none" }}/>
      </div>
    </div>
  );
}
