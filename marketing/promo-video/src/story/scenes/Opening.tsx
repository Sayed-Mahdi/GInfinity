/** Hook → problem → turn. Everything lands on the 120 BPM grid (beat = 15 frames). */
import { AlertTriangle, MessageCircle, Repeat } from "lucide-react";
import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { useLayout } from "../../components/layout";
import { InfinityMark } from "../../components/Logo";
import { ease } from "../../components/motion";
import { colors, fonts } from "../../theme";
import { BEAT, beatPulse } from "../beat";
import { Flash, Glitch, LightLeak, SpeedLines, Stage } from "../fx";
import { Headline, Slam } from "../type";

// ------------------------------------------------------------------ 1. Hook (0:00–0:04)
export const Hook: React.FC = () => {
  const f = useCurrentFrame();
  const { u, vertical } = useLayout();
  // a balance that spins like a slot machine, then freezes into "?"
  const spinning = f < 72;
  const value = spinning ? ((Math.sin(f * 12.9898) * 43758.5453) % 1 + 1) % 1 * 9000 + 120 : 0;
  const shown = spinning ? `$${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "$ ? ? ?";
  const pulse = beatPulse(f);
  return (
    <Stage hue="violet" grid={false}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 40 * u }}>
        <div style={{ fontFamily: fonts.sans, fontWeight: 900, fontSize: (vertical ? 150 : 190) * u, letterSpacing: -8 * u, fontVariantNumeric: "tabular-nums",
          color: spinning ? "rgba(244,247,255,.92)" : colors.negative, filter: `blur(${spinning ? 2.5 : 0}px)`, transform: `scale(${1 + pulse * 0.03})`,
          textShadow: `0 0 ${60 * u}px rgba(61,151,255,.35)` }}>{shown}</div>
        <Headline text="Where did your money *go this month?*" size={(vertical ? 70 : 76) * u} delay={20} align="center" maxWidth={(vertical ? 950 : 1500) * u} />
      </AbsoluteFill>
      <Flash at={72} length={8} color={colors.negative} strength={0.35} />
    </Stage>
  );
};

// ------------------------------------------------------------------ 2. Problem (0:04–0:12)
const Panel: React.FC<{ i: number; x: number; y: number; w: number; h: number; children: React.ReactNode; label: string }> = ({ i, x, y, w, h, children, label }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: f, fps, delay: i * BEAT * 2, config: { damping: 12, stiffness: 160, mass: 0.6 } });
  const tilt = [-4, 3, 2, -3][i % 4];
  return (
    <div style={{ position: "absolute", left: x, top: y, width: w, height: h, borderRadius: 26, overflow: "hidden", fontFamily: fonts.sans, color: colors.text,
      background: "linear-gradient(160deg, rgba(30,40,60,.96), rgba(14,20,32,.96))", border: "1px solid rgba(255,120,140,.35)",
      boxShadow: "0 30px 80px rgba(0,0,0,.6), 0 0 40px rgba(255,90,120,.15)", opacity: s, transform: `scale(${0.6 + 0.4 * s}) rotate(${tilt * s}deg)` }}>
      <div style={{ padding: "14px 20px", fontSize: 17, fontWeight: 800, letterSpacing: 3, color: "#ff9db0", borderBottom: "1px solid rgba(255,255,255,.08)" }}>{label.toUpperCase()}</div>
      <div style={{ position: "relative", height: h - 50 }}>{children}</div>
    </div>
  );
};

export const Problem: React.FC = () => {
  const f = useCurrentFrame();
  const { u, vertical, width, height } = useLayout();
  const W = vertical ? 900 : 1640, H = vertical ? 1300 : 760;
  const scale = Math.min((width - 80 * u) / W, (height - (vertical ? 500 : 200) * u) / H);
  const pw = vertical ? 440 : 520, ph = vertical ? 300 : 340;
  const slots = vertical
    ? [[0, 0], [460, 0], [0, 320], [460, 320], [0, 640], [460, 640]]
    : [[0, 0], [560, 0], [1120, 0], [0, 400], [560, 400], [1120, 400]];
  const blink = Math.floor(f / 6) % 2;
  const stress = interpolate(f, [0, 200], [0, 1], { extrapolateRight: "clamp" });
  const shake = f > 150 ? Math.sin(f * 2.3) * 6 * stress : 0;
  const slamOn = f >= 180;
  const content = (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
      <div style={{ position: "relative", width: W, height: H, transform: `scale(${scale}) translate(${shake}px, ${-shake}px)`, opacity: slamOn ? 0.25 : 1, filter: slamOn ? "blur(6px)" : undefined }}>
        <Panel i={0} x={slots[0][0]} y={slots[0][1]} w={pw} h={ph} label="Bank app">
          <div style={{ padding: 22 }}><div style={{ fontSize: 16, color: colors.muted }}>Available balance</div>
            <div style={{ fontSize: 52, fontWeight: 900, marginTop: 6 }}>$1,2??.??</div>
            <div style={{ marginTop: 14, fontSize: 16, color: "#ff9db0" }}>Where is the rest?</div></div>
        </Panel>
        <Panel i={1} x={slots[1][0]} y={slots[1][1]} w={pw} h={ph} label="budget_FINAL_v7.xlsx">
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", padding: 14, gap: 4, fontSize: 15, fontFamily: "monospace" }}>
            {Array.from({ length: 20 }, (_, k) => <div key={k} style={{ padding: "8px 6px", background: k === 13 ? (blink ? "rgba(255,90,120,.5)" : "rgba(255,90,120,.2)") : "rgba(255,255,255,.05)",
              color: k === 13 ? "#fff" : colors.muted }}>{k === 13 ? "#REF!" : k % 4 === 0 ? ["Rent", "Food", "Gas", "Fun", "Subs"][k / 4] : (k * 37 % 400).toFixed(0)}</div>)}
          </div>
        </Panel>
        <Panel i={2} x={slots[2][0]} y={slots[2][1]} w={pw} h={ph} label="Receipts">
          {Array.from({ length: 6 }, (_, k) => <div key={k} style={{ position: "absolute", left: 40 + k * 55, top: 30 + (k % 2) * 30, width: 130, height: 180, background: "#f3efe4",
            transform: `rotate(${(k - 3) * 9}deg)`, boxShadow: "0 10px 20px rgba(0,0,0,.4)", borderRadius: 4, opacity: 0.95 }} />)}
          <div style={{ position: "absolute", bottom: 16, left: 20, fontSize: 18, color: "#ff9db0", fontWeight: 700 }}>Where's the TV warranty?</div>
        </Panel>
        <Panel i={3} x={slots[3][0]} y={slots[3][1]} w={pw} h={ph} label="Renewed">
          {[["Netflix", "$15.49"], ["Spotify", "$10.99"], ["Gym", "$39.99"], ["iCloud+", "$2.99"]].map(([n, p], k) => (
            <div key={n} style={{ display: "flex", alignItems: "center", gap: 12, margin: "12px 18px", padding: "10px 14px", borderRadius: 14, background: "rgba(255,90,120,.12)",
              opacity: interpolate(f, [90 + k * 8, 96 + k * 8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) }}>
              <Repeat size={20} color={colors.negative} /><span style={{ flex: 1, fontWeight: 700 }}>{n}</span><span>{p}</span></div>
          ))}
        </Panel>
        <Panel i={4} x={slots[4][0]} y={slots[4][1]} w={pw} h={ph} label="Group chat">
          {[["Sam", "who paid for dinner??"], ["Priya", "I think I owe someone $40"], ["Sam", "can someone just do the math"]].map(([n, m], k) => (
            <div key={k} style={{ display: "flex", gap: 10, alignItems: "flex-start", margin: "12px 16px",
              opacity: interpolate(f, [120 + k * 10, 126 + k * 10], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) }}>
              <MessageCircle size={22} color={colors.accent} /><div><b>{n}</b><div style={{ color: colors.muted, fontSize: 16 }}>{m}</div></div></div>
          ))}
        </Panel>
        <Panel i={5} x={slots[5][0]} y={slots[5][1]} w={pw} h={ph} label="Card alert">
          <div style={{ padding: 24, display: "flex", gap: 16, alignItems: "center" }}>
            <AlertTriangle size={56} color="#f5b544" /><div><div style={{ fontSize: 26, fontWeight: 800 }}>Payment due</div><div style={{ color: colors.muted, fontSize: 18 }}>in 3 days · $412.80</div></div>
          </div>
        </Panel>
      </div>
    </AbsoluteFill>
  );
  return (
    <Stage hue="magenta" grid={false}>
      <AbsoluteFill style={{ background: `radial-gradient(ellipse at center, transparent 35%, rgba(255,40,80,${0.3 * stress}) 100%)` }} />
      <Glitch at={168} length={12}>{content}</Glitch>
      {slamOn && (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
          <Slam words={["6 APPS.", "0 ANSWERS."]} size={(vertical ? 170 : 220) * u} start={180} every={BEAT * 2} accentIndex={[1]} />
        </AbsoluteFill>
      )}
      <Flash at={180} length={6} strength={0.4} />
    </Stage>
  );
};

// ------------------------------------------------------------------ 3. Turn (0:12–0:16): rewind, then the idea
export const Turn: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { u, vertical } = useLayout();
  const rewind = interpolate(f, [0, 40], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });
  const core = spring({ frame: f, fps, delay: 30, config: { damping: 14 } });
  const build = interpolate(f, [60, 120], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <Stage hue="blue" grid={false}>
      {/* VHS rewind streaks pulling everything to the centre */}
      <AbsoluteFill style={{ opacity: rewind, background: "repeating-linear-gradient(0deg, rgba(255,255,255,.06) 0 3px, transparent 3px 9px)" }} />
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
        {Array.from({ length: 12 }, (_, i) => {
          const a = (i / 12) * Math.PI * 2;
          const r = 900 * u * rewind;
          return <div key={i} style={{ position: "absolute", width: 260 * u, height: 170 * u, borderRadius: 20 * u, background: "rgba(40,50,72,.8)",
            border: "1px solid rgba(255,140,160,.3)", transform: `translate(${Math.cos(a) * r}px, ${Math.sin(a) * r * 0.6}px) rotate(${a * 40 * rewind}deg) scale(${0.2 + rewind * 0.8})`,
            opacity: rewind, filter: `blur(${(1 - rewind) * 6}px)` }} />;
        })}
        <div style={{ position: "absolute", width: 40 * u + core * 260 * u, height: 40 * u + core * 260 * u, borderRadius: "50%",
          background: `radial-gradient(circle, rgba(255,255,255,${0.9 * core}), rgba(61,151,255,${0.5 * core}) 40%, transparent 70%)`, filter: `blur(${10 * u}px)` }} />
      </AbsoluteFill>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 50 * u }}>
        <div style={{ transform: `scale(${0.6 + core * 0.4})`, opacity: core }}><InfinityMark size={(vertical ? 240 : 280) * u} delay={34} drawFrames={26} /></div>
        <Headline text="What if it all lived in *one place?*" size={(vertical ? 78 : 86) * u} delay={50} align="center" maxWidth={(vertical ? 950 : 1600) * u} />
      </AbsoluteFill>
      {/* build-up into the drop: zoom + light */}
      <AbsoluteFill style={{ background: `radial-gradient(circle, rgba(124,192,255,${build * 0.35}), transparent 60%)`, transform: `scale(${1 + build * 0.3})` }} />
      <SpeedLines at={100} length={24} />
      <LightLeak from={10} to={70} color="140,180,255" />
      <Flash at={0} length={8} strength={0.6} />
    </Stage>
  );
};
