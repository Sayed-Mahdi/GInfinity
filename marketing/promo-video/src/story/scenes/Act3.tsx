/** Act 2 finale + Act 3: G AI, why GInfinity, montage, call to action. */
import { Check, Layers, Sparkles } from "lucide-react";
import React from "react";
import { AbsoluteFill, interpolate } from "remotion";
import { Background } from "../../components/Background";
import { BrowserFrame, Shot } from "../../components/Frames";
import { Eyebrow, KineticText } from "../../components/KineticText";
import { InfinityMark, Logo } from "../../components/Logo";
import { useLayout } from "../../components/layout";
import { fadeOut, pop } from "../../components/motion";
import { config } from "../../config";
import { accentGradient, colors, fonts } from "../../theme";
import { StoryScene } from "../StoryScene";
import { at, Card, typed, useF, usePop } from "../ui";

// ------------------------------------------------------------------ G AI (two questions)
const QA = [
  { q: "How much did I spend on groceries this month?", a: "You spent $228.85 on groceries in November. That's 62% of your spending and your top category.", start: 12 },
  { q: "Can I afford a $500 trip in December?", a: "Yes. You have $4,091.32 left after this month's spending, so a $500 trip still leaves $3,591.32.", start: 128 },
];
export const GAI_TYPING = QA.map((x) => x.start);
export const GAIStory: React.FC = () => {
  const { f } = useF();
  return (
    <StoryScene eyebrow="G AI assistant" title="Questions? *Just ask G.*" sub="Answers come straight from your own numbers." hue="violet">
      <Card w={1000} appear={usePop(2)} glow style={{ left: 50, top: 0, minHeight: 680 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14, color: colors.muted, fontSize: 21, fontWeight: 600, marginBottom: 20 }}>
          <InfinityMark size={54} drawFrames={1} /> G · your money assistant
        </div>
        {QA.map(({ q, a, start }, i) => {
          if (f < start - 4) return null;
          const typedQ = typed(q, f, start, 1.1);
          const think = f > start + q.length / 1.1 + 4 && f < start + q.length / 1.1 + 22;
          const ansStart = start + q.length / 1.1 + 22;
          const words = a.split(" ");
          const shown = Math.floor(interpolate(f, [ansStart, ansStart + 40], [0, words.length], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
          // the first exchange slides up when the second begins
          const lift = i === 0 ? at(f, QA[1].start - 10, QA[1].start + 6) : 0;
          return (
            <div key={i} style={{ display: "flex", flexDirection: "column", gap: 18, marginBottom: 26, opacity: 1 - lift * 0.55, transform: `translateY(${-lift * 20}px)` }}>
              <div style={{ alignSelf: "flex-end", maxWidth: "75%", padding: "18px 24px", borderRadius: "24px 24px 6px 24px", background: colors.accentDeep, color: "#fff", fontSize: 26, lineHeight: 1.35 }}>
                {typedQ}<span style={{ opacity: typedQ.length < q.length && Math.floor(f / 7) % 2 ? 1 : 0 }}>|</span>
              </div>
              {f > start + q.length / 1.1 + 4 && (
                <div style={{ display: "flex", gap: 16, alignItems: "flex-start" }}>
                  <span style={{ width: 52, height: 52, borderRadius: "50%", flexShrink: 0, display: "grid", placeItems: "center", background: accentGradient }}><Sparkles size={26} color="#06101f" /></span>
                  <div style={{ padding: "18px 24px", borderRadius: "6px 24px 24px 24px", background: colors.surfaceSoft, border: `1px solid ${colors.border}`, fontSize: 26, lineHeight: 1.4, maxWidth: "80%" }}>
                    {think ? <span style={{ display: "inline-flex", gap: 9 }}>{[0, 1, 2].map((k) => <span key={k} style={{ width: 13, height: 13, borderRadius: "50%", background: colors.muted, opacity: 0.3 + 0.7 * Math.max(0, Math.sin((f - k * 4) / 4)) }} />)}</span>
                      : words.slice(0, shown).map((w, k) => <span key={k} style={{ color: /\$|\d+%/.test(w) ? colors.positive : undefined, fontWeight: /\$|\d+%/.test(w) ? 700 : 400 }}>{w} </span>)}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </Card>
    </StoryScene>
  );
};

// ------------------------------------------------------------------ Why GInfinity
const TOOLS = ["Budgets & goals", "Bank sync", "Statement import", "Split bills", "Receipt scanning", "Reimbursements", "Document vault", "Investments", "AI assistant"];
export const WhyUs: React.FC = () => {
  const { f, fps } = useF();
  const { u, vertical } = useLayout();
  const merge = at(f, 150, 185);
  return (
    <AbsoluteFill>
      <Background />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: (vertical ? 170 : 70) * u, gap: 20 * u }}>
        <Eyebrow text="Why GInfinity" size={(vertical ? 26 : 20) * u} />
        <KineticText text="One app instead of *nine.*" size={(vertical ? 96 : 84) * u} align="center" delay={4} />
      </AbsoluteFill>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingTop: (vertical ? 260 : 190) * u }}>
        <div style={{ display: "grid", gridTemplateColumns: `repeat(${vertical ? 2 : 3}, ${(vertical ? 440 : 470) * u}px)`, gap: 18 * u }}>
          {TOOLS.map((t, i) => {
            const s = pop(f, fps, 18 + i * 7, 14);
            const cols = vertical ? 2 : 3;
            const cx = (i % cols) - (cols - 1) / 2, cy = Math.floor(i / cols) - (Math.ceil(TOOLS.length / cols) - 1) / 2;
            return (
              <div key={t} style={{
                display: "flex", alignItems: "center", gap: 16 * u, padding: `${20 * u}px ${24 * u}px`, borderRadius: 20 * u,
                background: "rgba(16,25,37,.85)", border: "1px solid rgba(130,170,230,.22)", fontFamily: fonts.sans, fontSize: 28 * u, fontWeight: 600, color: colors.text,
                opacity: s * (1 - merge),
                transform: `translate(${-cx * 480 * u * merge}px, ${-cy * 110 * u * merge}px) scale(${(0.8 + 0.2 * s) * (1 - merge * 0.6)})`,
              }}>
                <span style={{ width: 40 * u, height: 40 * u, borderRadius: "50%", display: "grid", placeItems: "center", background: "rgba(57,214,170,.15)", border: `1px solid ${colors.positive}` }}>
                  <Check size={24 * u} color={colors.positive} strokeWidth={3} />
                </span>{t}
              </div>
            );
          })}
        </div>
      </AbsoluteFill>
      {/* everything merges into the GInfinity mark */}
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingTop: (vertical ? 260 : 190) * u, opacity: merge }}>
        <div style={{ display: "flex", alignItems: "center", gap: 30 * u, padding: `${30 * u}px ${50 * u}px`, borderRadius: 30 * u, background: "rgba(16,25,37,.9)",
          border: `1px solid ${colors.accent}`, boxShadow: `0 0 ${90 * u}px rgba(61,151,255,.4)`, transform: `scale(${0.6 + 0.4 * merge})` }}>
          <Layers size={64 * u} color={colors.accent} />
          <div style={{ fontFamily: fonts.sans, fontSize: 52 * u, fontWeight: 800, color: colors.text }}>9 tools → 1 app</div>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// ------------------------------------------------------------------ Montage (cuts on the beat: 120 BPM = 15 frames)
const MONTAGE = ["overview.jpg", "transactions.jpg", "budgets.jpg", "subscriptions.jpg", "split.jpg", "receipts.jpg", "investments.jpg", "analytics.jpg", "theme-cobalt-pop-dark-overview.jpg"];
export const MONTAGE_CUT = 15;
export const Montage: React.FC = () => {
  const { f } = useF();
  const { u, vertical } = useLayout();
  const i = Math.min(MONTAGE.length - 1, Math.floor(f / MONTAGE_CUT));
  const local = (f % MONTAGE_CUT) / MONTAGE_CUT;
  const dir = i % 2 ? 1 : -1;
  const w = (vertical ? 1000 : 1500) * u;
  return (
    <AbsoluteFill>
      <Background grid={false} />
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
        <div style={{ transform: `perspective(1600px) rotateY(${dir * (6 - local * 12)}deg) scale(${1.04 - local * 0.06}) translateX(${dir * (1 - local) * 40 * u}px)` }}>
          <BrowserFrame width={w}><Shot src={MONTAGE[i]} from={{ scale: 1.08, x: -2, y: 0 }} to={{ scale: 1.08, x: -2, y: 0 }} /></BrowserFrame>
        </div>
      </AbsoluteFill>
      {/* white flash on each cut */}
      <AbsoluteFill style={{ background: "#fff", opacity: interpolate(f % MONTAGE_CUT, [0, 3], [0.18, 0], { extrapolateRight: "clamp" }) }} />
    </AbsoluteFill>
  );
};

// ------------------------------------------------------------------ Call to action
export const StoryOutro: React.FC<{ durationInFrames: number }> = ({ durationInFrames }) => {
  const { f, fps } = useF();
  const { u, vertical } = useLayout();
  const btn = pop(f, fps, 50, 12);
  const sweep = interpolate(f, [70, 110], [-120, 220], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ opacity: fadeOut(f, durationInFrames, 24) }}>
      <Background grid />
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 48 * u }}>
        <Logo size={(vertical ? 150 : 170) * u} delay={0} />
        <KineticText text="Your money, *finally in one place.*" size={(vertical ? 60 : 64) * u} delay={26} align="center" maxWidth={(vertical ? 920 : 1500) * u} />
        <div style={{ position: "relative", overflow: "hidden", padding: `${30 * u}px ${72 * u}px`, borderRadius: 99, background: accentGradient, fontFamily: fonts.sans,
          fontSize: (vertical ? 50 : 46) * u, fontWeight: 800, color: "#04101f", boxShadow: `0 ${20 * u}px ${70 * u}px rgba(61,151,255,.45)`, opacity: btn, transform: `scale(${0.6 + 0.4 * btn})` }}>
          {config.cta}
          <div style={{ position: "absolute", top: 0, bottom: 0, left: `${sweep}%`, width: "40%", background: "linear-gradient(100deg, transparent, rgba(255,255,255,.65), transparent)", transform: "skewX(-20deg)" }} />
        </div>
        <div style={{ fontFamily: fonts.sans, textAlign: "center", opacity: at(f, 70, 90) }}>
          <div style={{ fontSize: (vertical ? 46 : 40) * u, fontWeight: 600, color: colors.text }}>{config.url}</div>
          <div style={{ fontSize: (vertical ? 30 : 26) * u, color: colors.muted, marginTop: 10 * u }}>{config.ctaSub}</div>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
