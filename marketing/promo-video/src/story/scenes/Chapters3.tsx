/** Chapters 06–08 + proof, montage and call to action. */
import { Check, Lock, ShieldCheck, Sparkles } from "lucide-react";
import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Counter } from "../../components/Callout";
import { useLayout } from "../../components/layout";
import { InfinityMark, Logo } from "../../components/Logo";
import { config } from "../../config";
import { accentGradient, colors, fonts } from "../../theme";
import { BEAT, beatPulse } from "../beat";
import { ChapterScene } from "../ChapterScene";
import { Laptop3D, Phone3D, ScreenShot } from "../devices";
import { Flash, GlowCard, LightLeak, SpeedLines, Stage } from "../fx";
import { MobileScreen, shotOr } from "../mobile";
import { Headline, Slam } from "../type";
import { at, Badge, Bars, Donut, LineChart, money, typed } from "../ui";

const pop = (f: number, fps: number, delay: number) => spring({ frame: f, fps, delay, config: { damping: 13, stiffness: 150, mass: 0.6 } });

// ------------------------------------------------------------------ 06 Track everything (camera pans across 3 cards)
export const TrackEverything: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  // camera: hold on card 1, glide to 2, glide to 3 (each move on a bar line)
  const camX = interpolate(f, [70, 90, 150, 170], [0, -380, -380, -760], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const steps = ["Submitted", "Approved", "Part paid", "Paid"];
  const stage = Math.min(3, Math.floor(at(f, 8, 64) * 3.999));
  const owed = interpolate(f, [24, 44, 50, 64], [300, 200, 200, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const parts = [{ v: 228.85, color: "#3d97ff" }, { v: 64.2, color: "#b6a9ff" }, { v: 29.47, color: "#39d6aa" }, { v: 18.9, color: "#f5b544" }, { v: 12.5, color: "#ff708c" }];
  return (
    <ChapterScene n={6} tag="Track everything" title="Owed, invested, spent. *All tracked.*" sub="Reimbursements, investments and spending trends, side by side." hue="blue" stageW={1150} stageH={760}>
      <div style={{ position: "absolute", left: 0, top: 60, width: 1900, height: 640, transform: `translateX(${camX}px)` }}>
        {/* reimbursements */}
        <GlowCard w={520} x={0} y={0} h={600} appear={pop(f, fps, 2)} shineAt={20}>
          <div style={{ fontFamily: fonts.sans }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><span style={{ fontSize: 24, fontWeight: 800 }}>Conference hotel</span>
              <Badge text={stage === 3 ? "Paid in full" : steps[stage]} tone={stage === 3 ? "green" : "amber"} /></div>
            <div style={{ fontSize: 17, color: colors.muted, marginTop: 4 }}>Reimbursement · Acme Corp</div>
            {steps.map((s, i) => (
              <div key={s} style={{ display: "flex", alignItems: "center", gap: 14, marginTop: 22 }}>
                <span style={{ width: 40, height: 40, borderRadius: "50%", display: "grid", placeItems: "center", background: i <= stage ? colors.positive : colors.surfaceSoft,
                  border: `2px solid ${i <= stage ? colors.positive : colors.border}`, transform: `scale(${i <= stage ? 1 : 0.85})` }}>{i <= stage && <Check size={22} color="#04140e" strokeWidth={3} />}</span>
                <span style={{ fontSize: 20, fontWeight: 700, color: i <= stage ? colors.text : colors.muted }}>{s}</span>
              </div>
            ))}
            <div style={{ marginTop: 26, fontSize: 16, color: colors.muted }}>Still owed</div>
            <div style={{ fontSize: 46, fontWeight: 900, color: owed === 0 ? colors.positive : colors.text, fontVariantNumeric: "tabular-nums" }}>{money(owed)}</div>
          </div>
        </GlowCard>
        {/* investments */}
        <GlowCard w={560} x={570} y={0} h={600} appear={pop(f, fps, 66)} accent={colors.positive} shineAt={90}>
          <div style={{ fontFamily: fonts.sans }}>
            <div style={{ fontSize: 18, color: colors.muted }}>NVIDIA · NVDA · 6 shares</div>
            <div style={{ fontSize: 54, fontWeight: 900 }}><Counter value={720} delay={74} duration={30} /></div>
            <Badge text="+$119.40 (+19.88%)" tone="green" appear={at(f, 96, 104)} size={20} />
            <div style={{ marginTop: 26 }}><LineChart points={[100, 97, 104, 101, 108, 113, 109, 115, 119, 116, 120]} w={490} h={240} progress={at(f, 74, 130)} /></div>
            <div style={{ marginTop: 18, display: "flex", justifyContent: "space-between", fontSize: 17, color: colors.muted }}><span>Bought 10 @ $100</span><span>Sold 4 @ $150</span></div>
          </div>
        </GlowCard>
        {/* analytics */}
        <GlowCard w={560} x={1180} y={0} h={600} appear={pop(f, fps, 146)} accent="#b6a9ff" shineAt={170}>
          <div style={{ fontFamily: fonts.sans }}>
            <div style={{ fontSize: 24, fontWeight: 800, marginBottom: 16 }}>Where it went</div>
            <div style={{ display: "flex", justifyContent: "center" }}>
              <Donut parts={parts} size={240} progress={at(f, 152, 200)} center={<div style={{ textAlign: "center" }}><div style={{ fontSize: 30, fontWeight: 900 }}><Counter value={353.92} delay={152} duration={40} /></div><div style={{ fontSize: 14, color: colors.muted }}>November</div></div>} />
            </div>
            <div style={{ marginTop: 18 }}><Bars values={[310, 280, 365, 298, 342, 354]} labels={["Jun", "Jul", "Aug", "Sep", "Oct", "Nov"]} w={490} h={150} progress={at(f, 160, 220)} highlight={5} /></div>
          </div>
        </GlowCard>
      </div>
    </ChapterScene>
  );
};

// ------------------------------------------------------------------ 07 G AI (phone chat)
const QA = [
  { q: "How much did I spend on groceries this month?", a: "You spent $228.85 on groceries in November. That's 62% of your spending.", start: 14 },
  { q: "Can I afford a $500 trip in December?", a: "Yes. You have $4,091.32 left after this month's spending, so a $500 trip still leaves $3,591.32.", start: 132 },
];
export const GAI_TYPING_FRAMES = QA.map((x) => x.start);
export const GAI: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const phoneIn = spring({ frame: f, fps, delay: 0, config: { damping: 16 } });
  const scroll = at(f, QA[1].start - 12, QA[1].start + 6) * 250;
  return (
    <ChapterScene n={7} tag="Just ask" title="Questions? *Just ask G.*" sub="Answers come straight from your own numbers." hue="violet">
      {/* glowing G behind the phone */}
      <div style={{ position: "absolute", left: 300, top: 40, width: 560, height: 560, borderRadius: "50%", background: "radial-gradient(circle, rgba(139,120,255,.45), transparent 65%)",
        transform: `scale(${1 + beatPulse(f, 4) * 0.06})`, filter: "blur(20px)" }} />
      <div style={{ position: "absolute", left: 360, top: 0 }}>
        <Phone3D height={770} pose={{ ry: -12 + 8 * phoneIn, rx: 5, y: (1 - phoneIn) * 260 }}>
          <MobileScreen title="Ask G" right={<InfinityMark size={52} drawFrames={1} />}>
            <div style={{ position: "absolute", left: 0, right: 0, top: 0, transform: `translateY(${-scroll}px)` }}>
              {QA.map(({ q, a, start }, i) => {
                if (f < start - 2) return null;
                const tq = typed(q, f, start, 1.2);
                const thinkFrom = start + q.length / 1.2 + 2, ansFrom = thinkFrom + 16;
                const words = a.split(" ");
                const shown = Math.floor(interpolate(f, [ansFrom, ansFrom + 34], [0, words.length], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
                return (
                  <div key={i} style={{ padding: "8px 16px 16px" }}>
                    <div style={{ marginLeft: "auto", maxWidth: "82%", padding: "14px 18px", borderRadius: "22px 22px 6px 22px", background: colors.accentDeep, fontSize: 19, lineHeight: 1.35, width: "fit-content" }}>{tq}</div>
                    {f > thinkFrom && (
                      <div style={{ display: "flex", gap: 10, marginTop: 14 }}>
                        <span style={{ width: 38, height: 38, borderRadius: "50%", flexShrink: 0, display: "grid", placeItems: "center", background: accentGradient }}><Sparkles size={20} color="#06101f" /></span>
                        <div style={{ padding: "14px 18px", borderRadius: "6px 22px 22px 22px", background: colors.surfaceSoft, border: `1px solid ${colors.border}`, fontSize: 19, lineHeight: 1.4 }}>
                          {f < ansFrom ? <span style={{ display: "inline-flex", gap: 7 }}>{[0, 1, 2].map((k) => <span key={k} style={{ width: 10, height: 10, borderRadius: "50%", background: colors.muted, opacity: 0.3 + 0.7 * Math.max(0, Math.sin((f - k * 4) / 4)) }} />)}</span>
                            : words.slice(0, shown).map((w, k) => <span key={k} style={{ color: /\$|\d+%/.test(w) ? colors.positive : undefined, fontWeight: /\$|\d+%/.test(w) ? 800 : 400 }}>{w} </span>)}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <div style={{ position: "absolute", left: 14, right: 14, bottom: 22, height: 54, borderRadius: 27, background: "rgba(130,170,230,.1)", border: `1px solid ${colors.border}`,
              display: "flex", alignItems: "center", padding: "0 20px", color: colors.muted, fontSize: 16 }}>Ask about your money…</div>
          </MobileScreen>
        </Phone3D>
      </div>
    </ChapterScene>
  );
};

// ------------------------------------------------------------------ 08 Yours, everywhere (themes switch on the beat)
const THEMES = [["overview.jpg", "Midnight Blue"], ["theme-carbon-signal-dark-overview.jpg", "Carbon Signal"], ["theme-cobalt-pop-dark-overview.jpg", "Cobalt Pop"], ["theme-midnight-blue-light-overview.jpg", "Midnight Light"]];
export const THEME_SWITCH = BEAT * 2;
export const Everywhere: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const idx = Math.min(THEMES.length - 1, Math.floor(Math.max(0, f - 20) / THEME_SWITCH));
  const local = Math.max(0, f - 20) % THEME_SWITCH;
  const wipe = interpolate(local, [0, 8], [0, 100], { extrapolateRight: "clamp" });
  const prev = Math.max(0, idx - 1);
  const phoneIn = spring({ frame: f, fps, delay: 30, config: { damping: 15 } });
  return (
    <ChapterScene n={8} tag="Yours, everywhere" title="Your style. *Your device.*" sub="Four designs, light and dark, on your laptop and your phone.">
      <div style={{ position: "absolute", left: 0, top: 60 }}>
        <Laptop3D width={900} pose={{ ry: -10, rx: 4 }}>
          <div style={{ position: "absolute", inset: 0 }}><ScreenShot src={THEMES[prev][0]} /></div>
          <div style={{ position: "absolute", inset: 0, clipPath: idx === 0 && f < 20 ? undefined : `inset(0 ${100 - wipe}% 0 0)` }}><ScreenShot src={THEMES[idx][0]} /></div>
        </Laptop3D>
      </div>
      <div style={{ position: "absolute", left: 820, top: 120, opacity: phoneIn }}>
        <Phone3D height={600} pose={{ ry: -18, rx: 4, y: (1 - phoneIn) * 200 }}>
          <ScreenShot src={shotOr("phone-overview.jpg", "phone-overview.jpg")} scroll={interpolate(f, [40, 180], [0, 18], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })} />
        </Phone3D>
      </div>
      <div style={{ position: "absolute", left: 300, top: 680, padding: "12px 30px", borderRadius: 99, fontFamily: fonts.sans, fontSize: 26, fontWeight: 800,
        background: "rgba(10,16,26,.85)", border: "1px solid rgba(124,192,255,.5)", color: colors.text, transform: `scale(${1 + beatPulse(f) * 0.04})` }}>{THEMES[idx][1]}</div>
    </ChapterScene>
  );
};

// ------------------------------------------------------------------ Privacy (fast, 4 s)
export const Privacy: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { u, vertical } = useLayout();
  const shield = pop(f, fps, 0);
  const points = ["Only you can see your data", "Export or delete it anytime", "Two-step sign-in"];
  return (
    <Stage hue="teal">
      <AbsoluteFill style={{ flexDirection: vertical ? "column" : "row", alignItems: "center", justifyContent: "center", gap: 90 * u }}>
        <div style={{ position: "relative", width: 320 * u, height: 320 * u, display: "grid", placeItems: "center" }}>
          {[0, 1, 2].map((i) => { const t = ((f + i * 10) % 30) / 30; return <div key={i} style={{ position: "absolute", width: (200 + t * 240) * u, height: (200 + t * 240) * u, borderRadius: "50%", border: `${2 * u}px solid ${colors.positive}`, opacity: (1 - t) * 0.6 }} />; })}
          <div style={{ width: 210 * u, height: 210 * u, borderRadius: 60 * u, display: "grid", placeItems: "center", background: "radial-gradient(circle at 30% 25%, #4fe3bb, #0f7a5c)",
            boxShadow: `0 0 ${100 * u}px rgba(57,214,170,.5)`, transform: `scale(${shield * (1 + beatPulse(f) * 0.05)})` }}><ShieldCheck size={120 * u} color="#03140f" strokeWidth={1.8} /></div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 28 * u, alignItems: vertical ? "center" : "flex-start" }}>
          <Headline text="Private *by design.*" size={(vertical ? 100 : 96) * u} delay={4} align={vertical ? "center" : "left"} />
          {points.map((p, i) => {
            const s = pop(f, fps, 30 + i * BEAT);
            return <div key={p} style={{ display: "flex", alignItems: "center", gap: 18 * u, fontFamily: fonts.sans, fontSize: 36 * u, fontWeight: 700, color: colors.text, opacity: s, transform: `translateX(${(1 - s) * 60 * u}px)` }}>
              <span style={{ width: 50 * u, height: 50 * u, borderRadius: "50%", display: "grid", placeItems: "center", background: "rgba(57,214,170,.15)", border: `1px solid ${colors.positive}` }}>
                {i === 2 ? <Lock size={26 * u} color={colors.positive} /> : <Check size={28 * u} color={colors.positive} strokeWidth={3} />}</span>{p}</div>;
          })}
        </div>
      </AbsoluteFill>
    </Stage>
  );
};

// ------------------------------------------------------------------ Proof (second drop at 1:42)
const TOOLS = ["Budgets & goals", "Bank sync", "Statement import", "Subscriptions", "Split bills", "Smart receipts", "Reimbursements", "Investments", "G AI assistant"];
export const Proof: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { u, vertical } = useLayout();
  const gridIn = f >= BEAT * 6;
  const merge = at(f, BEAT * 13, BEAT * 15);
  const cols = vertical ? 2 : 3;
  return (
    <Stage hue="blue">
      {!gridIn && (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
          <Slam words={["NINE TOOLS.", "ONE APP.", "ZERO CHAOS."]} size={(vertical ? 150 : 200) * u} start={0} every={BEAT * 2} accentIndex={[1]} />
        </AbsoluteFill>
      )}
      {gridIn && (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", perspective: 1800 }}>
          <div style={{ display: "grid", gridTemplateColumns: `repeat(${cols}, ${(vertical ? 450 : 500) * u}px)`, gap: 20 * u, transformStyle: "preserve-3d" }}>
            {TOOLS.map((t, i) => {
              const d = BEAT * 6 + i * 3;
              const s = pop(f, fps, d);
              const cx = (i % cols) - (cols - 1) / 2, cy = Math.floor(i / cols) - (Math.ceil(TOOLS.length / cols) - 1) / 2;
              return (
                <div key={t} style={{ display: "flex", alignItems: "center", gap: 18 * u, padding: `${22 * u}px ${26 * u}px`, borderRadius: 22 * u, fontFamily: fonts.sans, fontSize: 30 * u, fontWeight: 800, color: colors.text,
                  background: "linear-gradient(160deg, rgba(24,38,60,.96), rgba(11,18,30,.96))", border: "1px solid rgba(124,192,255,.35)", boxShadow: `0 0 ${30 * u}px rgba(61,151,255,.2)`,
                  opacity: s * (1 - merge), transform: `translate3d(${-cx * 500 * u * merge}px, ${-cy * 110 * u * merge}px, ${(1 - s) * -600}px) rotateX(${(1 - s) * 50}deg) scale(${1 - merge * 0.6})` }}>
                  <span style={{ width: 44 * u, height: 44 * u, borderRadius: "50%", display: "grid", placeItems: "center", background: accentGradient }}><Check size={26 * u} color="#04101f" strokeWidth={3} /></span>{t}
                </div>
              );
            })}
          </div>
        </AbsoluteFill>
      )}
      {merge > 0 && (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", opacity: merge }}>
          <div style={{ display: "flex", alignItems: "center", gap: 34 * u, transform: `scale(${0.6 + 0.4 * merge})` }}>
            <InfinityMark size={170 * u} drawFrames={1} />
            <div style={{ fontFamily: fonts.sans, fontWeight: 900, fontSize: 80 * u, color: colors.text }}>= GInfinity</div>
          </div>
        </AbsoluteFill>
      )}
      <Flash at={0} length={10} strength={0.9} />
      <Flash at={BEAT * 6} length={8} strength={0.5} />
      <SpeedLines at={BEAT * 13} length={20} />
    </Stage>
  );
};

// ------------------------------------------------------------------ Montage (a cut every beat)
const MONTAGE: [string, "laptop" | "phone"][] = [["overview.jpg", "laptop"], ["phone-transactions.jpg", "phone"], ["budgets.jpg", "laptop"], ["phone-subscriptions.jpg", "phone"],
  ["split.jpg", "laptop"], ["receipts.jpg", "laptop"], ["phone-overview.jpg", "phone"], ["investments.jpg", "laptop"]];
export const Montage: React.FC = () => {
  const f = useCurrentFrame();
  const { u } = useLayout();
  const i = Math.min(MONTAGE.length - 1, Math.floor(f / BEAT));
  const local = (f % BEAT) / BEAT;
  const [src, kind] = MONTAGE[i];
  const dir = i % 2 ? 1 : -1;
  return (
    <Stage hue={i % 2 ? "violet" : "blue"} grid={false}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
        <div style={{ transform: `rotate(${dir * (3 - local * 6)}deg) scale(${1.08 - local * 0.08})` }}>
          {kind === "laptop"
            ? <Laptop3D width={1300 * u} pose={{ ry: dir * 12 * (1 - local), rx: 4 }}><ScreenShot src={src} /></Laptop3D>
            : <Phone3D height={820 * u} pose={{ ry: dir * 16 * (1 - local), rx: 4 }}><ScreenShot src={src} /></Phone3D>}
        </div>
      </AbsoluteFill>
      <AbsoluteFill style={{ background: "#fff", opacity: interpolate(f % BEAT, [0, 3], [0.22, 0], { extrapolateRight: "clamp" }), pointerEvents: "none" }} />
    </Stage>
  );
};

// ------------------------------------------------------------------ Call to action
export const CTA: React.FC<{ durationInFrames: number }> = ({ durationInFrames }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { u, vertical } = useLayout();
  const btn = pop(f, fps, BEAT * 3);
  const sweep = interpolate(f, [BEAT * 4, BEAT * 6], [-120, 220], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const out = interpolate(f, [durationInFrames - 24, durationInFrames], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ opacity: out }}>
      <Stage hue="blue">
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 46 * u }}>
          <div style={{ transform: `scale(${1 + beatPulse(f) * 0.03})` }}><Logo size={(vertical ? 160 : 180) * u} delay={0} /></div>
          <Headline text="Your money, *finally in one place.*" size={(vertical ? 66 : 72) * u} delay={BEAT * 1.5} align="center" maxWidth={(vertical ? 950 : 1600) * u} />
          <div style={{ position: "relative", overflow: "hidden", padding: `${30 * u}px ${76 * u}px`, borderRadius: 99, background: accentGradient, fontFamily: fonts.sans,
            fontSize: (vertical ? 52 : 48) * u, fontWeight: 900, color: "#04101f", boxShadow: `0 ${20 * u}px ${80 * u}px rgba(61,151,255,${0.45 + beatPulse(f) * 0.25})`,
            opacity: btn, transform: `scale(${(0.6 + 0.4 * btn) * (1 + beatPulse(f) * 0.03)})` }}>
            {config.cta}
            <div style={{ position: "absolute", top: 0, bottom: 0, left: `${sweep}%`, width: "40%", background: "linear-gradient(100deg, transparent, rgba(255,255,255,.7), transparent)", transform: "skewX(-20deg)" }} />
          </div>
          <div style={{ fontFamily: fonts.sans, textAlign: "center", opacity: at(f, BEAT * 4, BEAT * 5) }}>
            <div style={{ fontSize: (vertical ? 48 : 42) * u, fontWeight: 700, color: colors.text, letterSpacing: 1 }}>{config.url}</div>
            <div style={{ fontSize: (vertical ? 30 : 26) * u, color: colors.muted, marginTop: 10 * u }}>{config.ctaSub}</div>
          </div>
        </AbsoluteFill>
        <LightLeak from={0} to={60} />
      </Stage>
      <Flash at={0} length={12} strength={0.9} />
    </AbsoluteFill>
  );
};
