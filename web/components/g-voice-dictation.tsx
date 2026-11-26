"use client";

import { useEffect, useRef, useState } from "react";
import { LoaderCircle, Mic, Square, X } from "lucide-react";
import { request } from "@/lib/api";

type Phase = "idle" | "preparing" | "recording" | "transcribing";

type Props = {
  disabled?: boolean;
  onTranscript: (text: string) => void;
  onActivityChange?: (busy: boolean) => void;
};

const MAX_RECORDING_MS = 20_000;
const MAX_TRANSCRIPT_CHARS = 600;

/** Single-turn dictation. Unlike GVoiceMode, this never submits a chat message. */
export default function GVoiceDictation({ disabled = false, onTranscript, onActivityChange }: Props) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState("");
  const phaseRef = useRef<Phase>("idle");
  const mountedRef = useRef(false);
  const disabledRef = useRef(disabled);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const sequenceRef = useRef(0);
  const onTranscriptRef = useRef(onTranscript);
  const onActivityRef = useRef(onActivityChange);

  useEffect(() => { onTranscriptRef.current = onTranscript; }, [onTranscript]);
  useEffect(() => { onActivityRef.current = onActivityChange; }, [onActivityChange]);
  disabledRef.current = disabled;

  function setMode(next: Phase) {
    phaseRef.current = next;
    if (mountedRef.current) {
      setPhase(next);
      onActivityRef.current?.(next !== "idle");
    }
  }

  function clearTimer() {
    if (timeoutRef.current !== null) clearTimeout(timeoutRef.current);
    timeoutRef.current = null;
  }

  function releaseStream() {
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
  }

  function cancel() {
    sequenceRef.current += 1; // invalidate pending permission and network responses
    clearTimer();
    abortRef.current?.abort();
    abortRef.current = null;
    const recorder = recorderRef.current;
    recorderRef.current = null;
    if (recorder && recorder.state !== "inactive") {
      recorder.onstop = null; // discard cancelled recording
      recorder.ondataavailable = null;
      try { recorder.stop(); } catch { /* already stopped */ }
    }
    chunksRef.current = [];
    releaseStream();
    setMode("idle");
  }

  // All audio tracks and in-flight requests are released on navigation.
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      sequenceRef.current += 1;
      clearTimer();
      abortRef.current?.abort();
      const recorder = recorderRef.current;
      if (recorder) {
        recorder.onstop = null;
        recorder.ondataavailable = null;
        if (recorder.state !== "inactive") {
          try { recorder.stop(); } catch { /* already stopped */ }
        }
      }
      releaseStream();
    };
  }, []);

  // Dictation must not run underneath a voice conversation or during an AI reply.
  useEffect(() => {
    if (disabled && phaseRef.current !== "idle") cancel();
  }, [disabled]);

  // Do not keep recording unexpectedly in a background tab.
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden && (phaseRef.current === "preparing" || phaseRef.current === "recording")) cancel();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  function mimeType() {
    const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"];
    return candidates.find(candidate => MediaRecorder.isTypeSupported(candidate));
  }

  async function transcribe(blob: Blob, operation: number) {
    if (operation !== sequenceRef.current || !mountedRef.current) return;
    if (blob.size === 0) {
      setMode("idle");
      setError("No audio was captured. Please try again.");
      return;
    }
    setMode("transcribing");
    const controller = new AbortController();
    abortRef.current = controller;
    const type = blob.type.split(";")[0] || "audio/webm";
    const extension = type === "audio/mp4" ? "m4a" : type === "audio/ogg" ? "ogg" : "webm";
    const file = new FormData();
    file.append("file", blob, `g-dictation.${extension}`);
    try {
      const result = await request<{ text: string }>("/api/g/transcribe", {
        method: "POST", body: file, signal: controller.signal,
      });
      if (controller.signal.aborted || operation !== sequenceRef.current || !mountedRef.current) return;
      const words = result.text.trim().slice(0, MAX_TRANSCRIPT_CHARS);
      if (!words) throw new Error("No speech detected. Try speaking more clearly.");
      onTranscriptRef.current(words); // inserts in draft; DOES NOT submit
      setError("");
    } catch (exc) {
      if (controller.signal.aborted || operation !== sequenceRef.current || !mountedRef.current) return;
      setError(exc instanceof Error ? exc.message : "Couldn't transcribe the recording.");
    } finally {
      if (operation === sequenceRef.current && mountedRef.current) {
        abortRef.current = null;
        setMode("idle");
      }
    }
  }

  function finish() {
    if (phaseRef.current !== "recording") return;
    clearTimer();
    const recorder = recorderRef.current;
    if (!recorder) return;
    setMode("transcribing");
    try {
      if (recorder.state === "recording") recorder.stop();
    } catch {
      cancel();
      setError("Recording stopped unexpectedly. Please try again.");
    }
  }

  async function start() {
    if (phaseRef.current !== "idle" || disabledRef.current) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("Microphone recording isn't supported here. Use Chrome or Edge on localhost or HTTPS.");
      return;
    }
    setError("");
    const operation = ++sequenceRef.current;
    setMode("preparing");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      if (operation === sequenceRef.current && mountedRef.current) {
        setMode("idle");
        setError("Microphone permission was denied or no microphone is available.");
      }
      return;
    }
    if (operation !== sequenceRef.current || !mountedRef.current || disabledRef.current) {
      stream.getTracks().forEach(track => track.stop());
      return;
    }
    streamRef.current = stream;
    try {
      const format = mimeType();
      const recorder = format ? new MediaRecorder(stream, { mimeType: format }) : new MediaRecorder(stream);
      chunksRef.current = [];
      recorderRef.current = recorder;
      recorder.ondataavailable = event => { if (event.data.size) chunksRef.current.push(event.data); };
      recorder.onerror = () => {
        if (operation !== sequenceRef.current) return;
        cancel();
        setError("The microphone stopped unexpectedly. Please try again.");
      };
      recorder.onstop = () => {
        if (operation !== sequenceRef.current || !mountedRef.current) return;
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        chunksRef.current = [];
        recorderRef.current = null;
        releaseStream();
        void transcribe(blob, operation);
      };
      recorder.start(250);
      setMode("recording");
      timeoutRef.current = setTimeout(() => finish(), MAX_RECORDING_MS);
    } catch {
      cancel();
      setError("Couldn't start recording. Check your microphone and try again.");
    }
  }

  const busy = phase !== "idle";
  const status = error || (
    phase === "preparing" ? "Connecting microphone…" :
    phase === "recording" ? "Recording… tap square to transcribe" :
    phase === "transcribing" ? "Converting voice to text…" : ""
  );

  return (
    <div className="gi-dictation-controls">
      {status && <div className={`gi-dictation-status${error ? " gi-dictation-error" : ""}`}
        role={error ? "alert" : "status"} aria-live="polite">{status}</div>}
      <button type="button"
        className={`gi-voice-mic${phase === "recording" ? " gi-voice-mic-active" : ""}`}
        onClick={() => { if (phase === "recording") finish(); else if (phase === "idle") void start(); }}
        disabled={disabled || phase === "preparing" || phase === "transcribing"}
        aria-label={phase === "recording" ? "Stop recording and transcribe" : "Dictate message as text"}
        title={phase === "recording" ? "Stop and transcribe" : "Dictate a message (does not send)"}
        aria-pressed={phase === "recording"}>
        {phase === "recording" ? <Square size={17} fill="currentColor"/> :
          (phase === "preparing" || phase === "transcribing") ? <LoaderCircle className="gi-dictation-spinner" size={19}/> : <Mic size={20}/>}
      </button>
      {busy && <button type="button" className="gi-voice-mic gi-dictation-cancel" onClick={cancel}
        title="Cancel dictation" aria-label="Cancel dictation"><X size={17}/></button>}
    </div>
  );
}
