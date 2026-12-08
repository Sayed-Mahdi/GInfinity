/**
 * Mock UI kit for "how it works" scenes: StalkMoney-styled cards, rows, badges, buttons,
 * an animated cursor that moves and clicks, charts, and a phone shell.
 * Everything is driven by the current frame, so it renders identically every time.
 */
import { evolvePath } from "@remotion/paths";
import React from "react";
import { Img, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { ease, pop } from "../components/motion";
import { colors, fonts } from "../theme";

export const useF = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return { f: frame, fps };
};

export const money = (n: number, sign = false) =>
  `${sign ? (n < 0 ? "−" : "+") : n < 0 ? "−" : ""}$${Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** 0→1 between two frames with the house ease. */
export const at = (f: number, a: number, b: number) =>
  interpolate(f, [a, b], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });

/** Text typed out character by character. */
export const typed = (text: string, f: number, start: number, charsPerFrame = 0.8) =>
  text.slice(0, Math.max(0, Math.floor((f - start) * charsPerFrame)));

export const TONES = {
  blue: { fg: "#7cc0ff", bg: "rgba(61,151,255,.16)", bd: "rgba(61,151,255,.4)" },
  green: { fg: colors.positive, bg: "rgba(57,214,170,.14)", bd: "rgba(57,214,170,.45)" },
  red: { fg: colors.negative, bg: "rgba(255,112,140,.14)", bd: "rgba(255,112,140,.45)" },
  amber: { fg: "#f5b544", bg: "rgba(245,181,68,.14)", bd: "rgba(245,181,68,.45)" },
  violet: { fg: "#b6a9ff", bg: "rgba(139,120,255,.16)", bd: "rgba(139,120,255,.45)" },
  muted: { fg: colors.muted, bg: "rgba(170,185,208,.1)", bd: "rgba(170,185,208,.25)" },
};
export type Tone = keyof typeof TONES;

export const Card: React.FC<{
  w: number; h?: number; title?: string; right?: React.ReactNode; children?: React.ReactNode;
  style?: React.CSSProperties; appear?: number; glow?: boolean;
}> = ({ w, h, title, right, children, style, appear = 1, glow }) => (
  <div style={{
    position: "absolute", width: w, height: h, padding: 26, borderRadius: 24, boxSizing: "border-box",
    background: "linear-gradient(160deg, rgba(22,34,52,.96), rgba(13,21,33,.96))",
    border: "1px solid rgba(130,170,230,.22)", fontFamily: fonts.sans, color: colors.text,
    boxShadow: `0 30px 80px rgba(0,0,0,.5), inset 0 1px 0 rgba(255,255,255,.06)${glow ? ", 0 0 60px rgba(61,151,255,.25)" : ""}`,
    opacity: appear, transform: `translateY(${(1 - appear) * 40}px) scale(${0.96 + 0.04 * appear})`,
    ...style,
  }}>
    {title && (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 18 }}>
        <span style={{ fontSize: 24, fontWeight: 700, letterSpacing: -0.3 }}>{title}</span>{right}
      </div>
    )}
    {children}
  </div>
);

export const Badge: React.FC<{ text: string; tone?: Tone; appear?: number; size?: number }> = ({ text, tone = "blue", appear = 1, size = 16 }) => {
  const t = TONES[tone];
  return (
    <span style={{
      display: "inline-flex", alignItems: "center", gap: 6, padding: `${size * 0.3}px ${size * 0.75}px`, borderRadius: 99,
      fontSize: size, fontWeight: 700, color: t.fg, background: t.bg, border: `1px solid ${t.bd}`, whiteSpace: "nowrap",
      opacity: appear, transform: `scale(${0.6 + 0.4 * appear})`,
    }}>{text}</span>
  );
};

export const Avatar: React.FC<{ name: string; color: string; size?: number; style?: React.CSSProperties }> = ({ name, color, size = 44, style }) => (
  <span style={{
    width: size, height: size, borderRadius: "50%", display: "inline-grid", placeItems: "center", flexShrink: 0,
    background: `radial-gradient(circle at 30% 30%, ${color}, ${color}99)`, color: "#06101f",
    fontFamily: fonts.sans, fontWeight: 800, fontSize: size * 0.4, border: "2px solid rgba(255,255,255,.18)", ...style,
  }}>{name.slice(0, 1)}</span>
);

export const LogoTile: React.FC<{ file?: string; letter?: string; size?: number; color?: string }> = ({ file, letter, size = 44, color = colors.surfaceSoft }) => (
  <span style={{
    width: size, height: size, borderRadius: size * 0.26, display: "inline-grid", placeItems: "center", flexShrink: 0,
    background: color, border: `1px solid ${colors.border}`, fontFamily: fonts.sans, fontWeight: 800, fontSize: size * 0.42, color: colors.text,
  }}>
    {file ? <Img src={staticFile(`logos/${file}`)} style={{ width: size * 0.58, height: size * 0.58 }} /> : letter}
  </span>
);

/** One list row: icon, title + subtitle, amount, optional badge; slides in when `appear` goes 0→1. */
export const Row: React.FC<{
  icon?: React.ReactNode; title: string; sub?: string; amount?: string; amountTone?: Tone; badge?: React.ReactNode;
  appear?: number; strike?: number; highlight?: number; height?: number;
}> = ({ icon, title, sub, amount, amountTone, badge, appear = 1, strike = 0, highlight = 0, height = 66 }) => (
  <div style={{
    position: "relative", display: "flex", alignItems: "center", gap: 16, height, padding: "0 14px", borderRadius: 14,
    background: highlight ? `rgba(61,151,255,${0.12 * highlight})` : "transparent",
    borderBottom: "1px solid rgba(130,170,230,.1)", opacity: appear * (1 - strike * 0.45),
    transform: `translateX(${(1 - appear) * -60}px)`,
  }}>
    {icon}
    <div style={{ flex: 1, minWidth: 0 }}>
      <div style={{ fontSize: 21, fontWeight: 600 }}>{title}</div>
      {sub && <div style={{ fontSize: 16, color: colors.muted, marginTop: 2 }}>{sub}</div>}
    </div>
    {badge}
    {amount && (
      <div style={{ fontSize: 21, fontWeight: 700, fontVariantNumeric: "tabular-nums", minWidth: 120, textAlign: "right",
        color: amountTone ? TONES[amountTone].fg : colors.text }}>{amount}</div>
    )}
    {strike > 0 && <div style={{ position: "absolute", left: 14, top: "50%", height: 2, width: `${strike * 96}%`, background: colors.muted }} />}
  </div>
);

export const Button: React.FC<{ label: string; press?: number; tone?: "primary" | "ghost"; style?: React.CSSProperties; icon?: React.ReactNode }> = ({ label, press = 0, tone = "primary", style, icon }) => {
  const squash = 1 - 0.07 * Math.sin(Math.PI * Math.min(1, press));
  return (
    <div style={{
      display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 10, padding: "14px 26px", borderRadius: 14,
      fontFamily: fonts.sans, fontSize: 20, fontWeight: 700, transform: `scale(${squash})`,
      ...(tone === "primary"
        ? { background: colors.accentDeep, color: "#fff", boxShadow: `0 10px 30px rgba(31,116,224,${0.35 + 0.3 * Math.sin(Math.PI * Math.min(1, press))})` }
        : { background: "rgba(130,170,230,.08)", color: colors.text, border: `1px solid ${colors.border}` }),
      ...style,
    }}>{icon}{label}</div>
  );
};

/** A pointer that glides between keyframes and clicks (ripple). Coordinates are stage pixels. */
export type CursorKey = { f: number; x: number; y: number; click?: boolean };
export const Cursor: React.FC<{ keys: CursorKey[] }> = ({ keys }) => {
  const { f } = useF();
  let x = keys[0].x, y = keys[0].y;
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    if (f >= a.f && f <= b.f) {
      const t = at(f, a.f, b.f);
      x = a.x + (b.x - a.x) * t; y = a.y + (b.y - a.y) * t
        - Math.sin(Math.PI * t) * Math.min(60, Math.hypot(b.x - a.x, b.y - a.y) * 0.12); // slight arc, like a hand
    } else if (f > b.f) { x = b.x; y = b.y; }
  }
  const clicks = keys.filter((k) => k.click);
  const visible = interpolate(f, [keys[0].f - 8, keys[0].f], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const pressing = clicks.some((k) => f >= k.f && f < k.f + 6);
  return (
    <div style={{ position: "absolute", left: 0, top: 0, pointerEvents: "none", opacity: visible, zIndex: 50 }}>
      {clicks.map((k, i) => {
        const r = f - k.f;
        if (r < 0 || r > 18) return null;
        return <div key={i} style={{
          position: "absolute", left: k.x - 6 - r * 2.4, top: k.y - 6 - r * 2.4, width: 12 + r * 4.8, height: 12 + r * 4.8,
          borderRadius: "50%", border: "3px solid rgba(124,192,255,.9)", opacity: 1 - r / 18,
        }} />;
      })}
      <svg width={34} height={40} viewBox="0 0 24 28" style={{
        position: "absolute", left: x, top: y, transform: `scale(${pressing ? 0.86 : 1})`, transformOrigin: "top left",
        filter: "drop-shadow(0 6px 10px rgba(0,0,0,.55))",
      }}>
        <path d="M2 2 L2 22 L7.5 17 L11.5 26 L15 24.5 L11 15.8 L18.5 15.8 Z" fill="#fff" stroke="#0b1220" strokeWidth={1.6} strokeLinejoin="round" />
      </svg>
    </div>
  );
};

export const ProgressBar: React.FC<{ value: number; max: number; progress: number; tone?: Tone; height?: number }> = ({ value, max, progress, tone = "blue", height = 12 }) => {
  const pct = Math.min(1, (value / max) * progress);
  return (
    <div style={{ height, borderRadius: 99, background: "rgba(130,170,230,.12)", overflow: "hidden" }}>
      <div style={{ width: `${pct * 100}%`, height: "100%", borderRadius: 99, background: `linear-gradient(90deg, ${TONES[tone].fg}aa, ${TONES[tone].fg})`,
        boxShadow: `0 0 18px ${TONES[tone].fg}66` }} />
    </div>
  );
};

export const Ring: React.FC<{ value: number; size: number; color: string; label?: React.ReactNode; stroke?: number }> = ({ value, size, color, label, stroke = 14 }) => {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  return (
    <div style={{ position: "relative", width: size, height: size }}>
      <svg width={size} height={size} style={{ transform: "rotate(-90deg)" }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(130,170,230,.14)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - value)} style={{ filter: `drop-shadow(0 0 8px ${color})` }} />
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", textAlign: "center", fontFamily: fonts.sans }}>{label}</div>
    </div>
  );
};

export const Donut: React.FC<{ parts: { v: number; color: string }[]; size: number; progress: number; center?: React.ReactNode }> = ({ parts, size, progress, center }) => {
  const total = parts.reduce((a, p) => a + p.v, 0);
  const stroke = size * 0.16, r = (size - stroke) / 2, c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <div style={{ position: "relative", width: size, height: size }}>
      <svg width={size} height={size} style={{ transform: "rotate(-90deg)" }}>
        {parts.map((p, i) => {
          const len = (p.v / total) * c * progress;
          const el = <circle key={i} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={p.color} strokeWidth={stroke}
            strokeDasharray={`${Math.max(0, len - 4)} ${c}`} strokeDashoffset={-offset} />;
          offset += (p.v / total) * c * progress;
          return el;
        })}
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", fontFamily: fonts.sans }}>{center}</div>
    </div>
  );
};

export const Bars: React.FC<{ values: number[]; labels: string[]; w: number; h: number; progress: number; highlight?: number }> = ({ values, labels, w, h, progress, highlight }) => {
  const max = Math.max(...values);
  const bw = w / values.length;
  return (
    <div style={{ position: "relative", width: w, height: h + 30, fontFamily: fonts.sans }}>
      {values.map((v, i) => {
        const bh = (v / max) * h * at(progress * 30, i * 1.5, i * 1.5 + 12);
        return (
          <div key={i} style={{ position: "absolute", left: i * bw + bw * 0.18, width: bw * 0.64, bottom: 30, height: bh, borderRadius: 8,
            background: i === highlight ? `linear-gradient(180deg, ${colors.accent}, ${colors.accentDeep})` : "rgba(124,192,255,.28)" }} />
        );
      })}
      {labels.map((l, i) => (
        <div key={l} style={{ position: "absolute", left: i * bw, width: bw, bottom: 0, textAlign: "center", fontSize: 15, color: colors.muted }}>{l}</div>
      ))}
    </div>
  );
};

/** Line chart that draws itself (uses @remotion/paths). */
export const LineChart: React.FC<{ points: number[]; w: number; h: number; progress: number; color?: string }> = ({ points, w, h, progress, color = colors.positive }) => {
  const max = Math.max(...points), min = Math.min(...points);
  const pts = points.map((p, i) => [(i / (points.length - 1)) * w, h - ((p - min) / (max - min || 1)) * h * 0.9 - h * 0.05]);
  const d = pts.map(([x, y], i) => `${i ? "L" : "M"} ${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  const { strokeDasharray, strokeDashoffset } = evolvePath(progress, d);
  return (
    <svg width={w} height={h} style={{ overflow: "visible" }}>
      <defs><linearGradient id="lc" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={color} stopOpacity={0.35} /><stop offset="1" stopColor={color} stopOpacity={0} /></linearGradient></defs>
      <path d={`${d} L ${w} ${h} L 0 ${h} Z`} fill="url(#lc)" opacity={progress} />
      <path d={d} fill="none" stroke={color} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round"
        strokeDasharray={strokeDasharray} strokeDashoffset={strokeDashoffset} style={{ filter: `drop-shadow(0 0 10px ${color})` }} />
    </svg>
  );
};

/** Phone shell with any content inside (for mock screens). Inner size 390×800. */
export const MockPhone: React.FC<{ scale?: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ scale = 1, children, style }) => (
  <div style={{
    position: "absolute", width: 420, height: 830, padding: 15, borderRadius: 62, boxSizing: "border-box",
    background: "linear-gradient(145deg,#2a3446,#0b0f17 60%,#1c2433)", transform: `scale(${scale})`, transformOrigin: "top left",
    boxShadow: "0 40px 100px rgba(0,0,0,.6), 0 0 60px rgba(61,151,255,.2), inset 0 0 0 1px rgba(255,255,255,.08)", ...style,
  }}>
    <div style={{ position: "relative", width: "100%", height: "100%", borderRadius: 48, overflow: "hidden", background: colors.bg }}>
      {children}
      <div style={{ position: "absolute", top: 12, left: "50%", transform: "translateX(-50%)", width: 120, height: 30, borderRadius: 99, background: "#000" }} />
    </div>
  </div>
);

/** Small "pop" helper for staggered items: returns 0→1 spring. */
export const usePop = (delay: number, damping = 14) => {
  const { f, fps } = useF();
  return pop(f, fps, delay, damping);
};
