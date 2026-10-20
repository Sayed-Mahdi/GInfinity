"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { ArrowUpRight, ArrowUp, Check, Clipboard, Paperclip, Sparkles, Trash2, UserRound, Mic, Volume2, VolumeX } from "lucide-react";
import Link from "next/link";
import { request, api, type SpendingInsights } from "@/lib/api";
import GVoiceMode from "@/components/g-voice-mode";
import "./voice-mode.css";

type Turn = {
  role: "user" | "assistant";
  content: string;
  mode?: "quick" | "instant" | "local_ai";
  duration_ms?: number;
};

type AIReply = {
  answer: string;
  period: string;
  verified: { income: string; expenses: string; net_cash_flow: string; recorded_transactions: number } | null;
  model: string;
  note: string;
  mode: "quick" | "instant" | "local_ai";
  duration_ms: number;
};

const SUGGESTIONS = [
  "How much did I spend this month?",
  "What are my biggest expense categories?",
  "Where did my spending increase since last month?",
  "When did I buy my last TV?",
];

function currentMonth() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function renderAnswer(content: string) {
  return content.split(/(\*\*[^*]+\*\*)/g).map((part, index) =>
    part.startsWith("**") && part.endsWith("**")
      ? <strong key={index}>{part.slice(2, -2)}</strong>
      : <span key={index}>{part}</span>
  );
}

export default function FinancialIntelligencePage() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [thinking, setThinking] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState<number | null>(null);
  const [voiceMode, setVoiceMode] = useState(false);
  const [insights, setInsights] = useState<SpendingInsights | null>(null);
  const [showInsights, setShowInsights] = useState(false);
  const [speakingIndex, setSpeakingIndex] = useState<number | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const pressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let active = true;
    api.spendingInsights(currentMonth())
      .then(value => { if (active) setInsights(value); })
      .catch(() => { /* Chat remains fully usable without insight summaries. */ });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [turns, thinking]);

  useEffect(() => () => {
    if (pressTimerRef.current) clearTimeout(pressTimerRef.current);
  }, []);

  function startVoiceHold() {
    if (thinking || voiceMode) return;
    pressTimerRef.current = setTimeout(() => { setVoiceMode(true); pressTimerRef.current = null; }, 350);
  }

  function cancelVoiceHold() {
    if (pressTimerRef.current) clearTimeout(pressTimerRef.current);
    pressTimerRef.current = null;
  }

  function speak(text: string, index: number) {
    if (!("speechSynthesis" in window)) {
      setError("Your browser doesn't support spoken responses.");
      return;
    }
    window.speechSynthesis.cancel();
    if (speakingIndex === index) {
      setSpeakingIndex(null);
      return;
    }
    const utterance = new SpeechSynthesisUtterance(text.replace(/\*\*/g, ""));
    utterance.rate = 1;
    utterance.onend = () => setSpeakingIndex(null);
    utterance.onerror = () => setSpeakingIndex(null);
    setSpeakingIndex(index);
    window.speechSynthesis.speak(utterance);
  }

  async function submit(message: string): Promise<string | null> {
    const question = message.trim();
    if (!question || thinking) return null;
    const history = turns.slice(-6);
    setTurns(previous => [...previous, { role: "user" as const, content: question }]);
    setDraft("");
    setError("");
    setThinking(true);
    try {
      const reply = await request<AIReply>("/api/g/chat", {
        method: "POST",
        body: JSON.stringify({ message: question, month: currentMonth(), history }),
      });
      setTurns(previous => [...previous, {
        role: "assistant" as const,
        content: reply.answer,
        mode: reply.mode,
        duration_ms: reply.duration_ms,
      }]);
      return reply.answer;
    } catch (exc) {
      setError(exc instanceof Error ? exc.message : "G couldn't respond. Please try again.");
      return null;
    } finally {
      setThinking(false);
      inputRef.current?.focus();
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submit(draft);
  }

  function newChat() {
    if (thinking) return;
    setTurns([]);
    setDraft("");
    setError("");
    setCopied(null);
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    setSpeakingIndex(null);
    inputRef.current?.focus();
  }

  async function copyAnswer(content: string, index: number) {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(index);
    } catch {
      setError("Couldn't copy this answer. Please select the text instead.");
    }
  }

  return (
    <div className="page-stack g-ai-page gi-v074-page">
      <section className="g-ai-chat-panel" aria-label="Financial Intelligence conversation">
        <header className="gi-v074-header">
          <div className="gi-v074-brand">
            <Sparkles size={22} aria-hidden="true" className="gi-v074-brand-spark" />
            <span>Financial Intelligence</span>
          </div>
          {turns.length > 0 && (
            <button type="button" onClick={newChat} disabled={thinking} className="gi-v074-newchat">
              <Trash2 size={15} aria-hidden="true" /> New chat
            </button>
          )}
        </header>

        {insights && <div className="gi-v090-insights">
          <button type="button" aria-expanded={showInsights}
            onClick={() => setShowInsights(value => !value)}>
            <span><Sparkles size={15} aria-hidden="true"/> Spending intelligence</span>
            <span>${insights.expense_total} recorded this month {showInsights ? "−" : "+"}</span>
          </button>
          {showInsights && <div className="gi-v090-insights-content">
            <p>Previous month: ${insights.previous_expense_total} recorded.
              {insights.data_status !== "both_months" && " One or both months have incomplete or no recorded expenses."}</p>
            {insights.top_category && <p>Top category: {insights.top_category.name} (${insights.top_category.amount}).</p>}
            {insights.category_increases.length > 0 && insights.data_status === "both_months" &&
              <p>Largest recorded category increase: {insights.category_increases[0].category} (+${insights.category_increases[0].increase}).</p>}
            <p className="gi-v090-insights-foot">Based only on transactions in GInfinity, not receipt totals.</p>
          </div>}
        </div>}
        <div className="g-ai-thread" role="log" aria-live="polite" aria-label="Conversation">
          {turns.length === 0 && (
            <div className="g-ai-empty">
              <div className="g-ai-monogram" aria-hidden="true"><span>∞</span></div>
              <h1>How can I help?</h1>
              <div className="g-ai-prompts">
                {SUGGESTIONS.map(question => (
                  <button type="button" key={question} onClick={() => void submit(question)} disabled={thinking}>
                    <span>{question}</span><ArrowUpRight size={17} aria-hidden="true" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {turns.map((turn, index) => (
            <div className={`g-ai-message g-ai-${turn.role}`} key={index}>
              <div className="g-ai-message-avatar" aria-hidden="true">
                {turn.role === "assistant" ? <Sparkles size={17} /> : <UserRound size={17} />}
              </div>
              <div className="g-ai-message-content">
                <span>{turn.role === "assistant" ? "G" : "You"}</span>
                <p>{turn.role === "assistant" ? renderAnswer(turn.content) : turn.content}</p>
                {turn.role === "assistant" && (
                  <div className="g-ai-answer-tools">
                    <span>{turn.mode === "quick" ? "Instant reply" : turn.mode === "instant" ? "Verified calculation" : "Local AI"}
                      {typeof turn.duration_ms === "number" ? ` · ${(turn.duration_ms / 1000).toFixed(1)}s` : ""}
                    </span>
                    <button type="button" onClick={() => speak(turn.content, index)}
                      title={speakingIndex === index ? "Stop speaking" : "Read aloud"}
                      aria-label={speakingIndex === index ? "Stop reading answer" : "Read answer aloud"}>
                      {speakingIndex === index ? <VolumeX size={14}/> : <Volume2 size={14}/>}
                      {speakingIndex === index ? "Stop" : "Listen"}
                    </button>
                    <button type="button" onClick={() => void copyAnswer(turn.content, index)} title="Copy answer">
                      {copied === index ? <Check size={14} /> : <Clipboard size={14} />}
                      {copied === index ? "Copied" : "Copy"}
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}

          {thinking && (
            <div className="g-ai-message g-ai-assistant">
              <div className="g-ai-message-avatar" aria-hidden="true"><Sparkles size={17}/></div>
              <div className="g-ai-message-content">
                <span>G</span>
                <p className="g-ai-thinking"><span className="g-ai-working-dots" aria-hidden="true"><i/><i/><i/></span> Thinking…</p>
              </div>
            </div>
          )}
          <div ref={bottomRef}/>
        </div>

        {error && <div className="g-ai-error" role="alert">{error}</div>}
        <div className="gi-v074-compose-wrap">
          <form className="g-ai-compose" onSubmit={onSubmit}>
            <Link href="/imports" className="gi-v074-attachment" aria-label="Go to Import Statement" title="Import a bank statement">
              <Paperclip size={21}/>
            </Link>
            <label htmlFor="g-question" className="sr-only">Ask G a financial question</label>
            <textarea id="g-question" ref={inputRef} rows={1} maxLength={600} value={draft}
              onChange={event => setDraft(event.target.value)}
              onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void submit(draft); } }}
              placeholder="Ask G about your finances…" disabled={thinking}/>
            <button type="button" className="gi-voice-mic"
              disabled={thinking} onClick={() => { cancelVoiceHold(); setVoiceMode(true); }}
              onPointerDown={startVoiceHold} onPointerUp={cancelVoiceHold}
              onPointerCancel={cancelVoiceHold} onPointerLeave={cancelVoiceHold}
              aria-label="Open continuous voice conversation" title="Talk to G (tap or hold)">
              <Mic size={20}/>
            </button>
            <button type="submit" disabled={thinking || !draft.trim()} aria-label="Send message"><ArrowUp size={22}/></button>
          </form>
        </div>
      </section>
      {voiceMode && <GVoiceMode onClose={() => setVoiceMode(false)} onAsk={submit}/>}
    </div>
  );
}
