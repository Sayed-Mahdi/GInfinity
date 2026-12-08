/**
 * Keynote look: pure black, spotlit, white type with an electric-blue accent, red stamps for
 * problems and one continuous line that becomes the infinity mark.
 */
import { evolvePath } from "@remotion/paths";
import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { fonts } from "../theme";

export const ink = {
  paper: "#000000",          // backdrop
  paperDeep: "#07080b",
  ink: "#F5F7FA",            // main text (white)
  inkSoft: "#9AA4B2",        // secondary text
  rule: "transparent",
  margin: "transparent",
  blue: "#B2FA1C",           // brand accent: StalkMoney lime (name kept so every scene follows)
  green: "#2BD9A0",
  red: "#FF4D4F",
  marker: "transparent",
  markerBlue: "rgba(61,139,255,.18)",
};

/**
 * Keynote-style stage: pure black, a soft spotlight from above, a faint reflective floor and a
 * vignette. No texture, lines or particles. (Named Paper for compatibility with existing scenes.)
 */
export const Paper: React.FC<{ children?: React.ReactNode; margin?: boolean; tint?: string }> = ({ children, tint }) => {
  const f = useCurrentFrame();
  const sway = Math.sin(f / 90) * 4; // the light breathes very slightly
  return (
    <AbsoluteFill style={{ background: "#000", overflow: "hidden" }}>
      <AbsoluteFill style={{ background: `radial-gradient(ellipse 55% 65% at ${50 + sway}% -8%, rgba(220,228,255,.16), rgba(120,140,200,.06) 45%, transparent 70%)` }} />
      <AbsoluteFill style={{ background: "linear-gradient(180deg, transparent 72%, rgba(40,60,110,.12) 86%, rgba(0,0,0,0) 100%)" }} />
      {tint && <AbsoluteFill style={{ background: tint }} />}
      {children}
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at center, transparent 65%, rgba(0,0,0,.45) 100%)", pointerEvents: "none" }} />
    </AbsoluteFill>
  );
};

/** A hand-inked line that draws itself along `d` between frames [from, to]. */
export const InkLine: React.FC<{ d: string; from: number; to: number; width: number; height: number; color?: string; stroke?: number; style?: React.CSSProperties }> = ({
  d, from, to, width, height, color = ink.ink, stroke = 5, style,
}) => {
  const f = useCurrentFrame();
  const p = interpolate(f, [from, to], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const { strokeDasharray, strokeDashoffset } = evolvePath(p, d);
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{ position: "absolute", overflow: "visible", pointerEvents: "none", ...style }}>
      <path d={d} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={strokeDasharray} strokeDashoffset={strokeDashoffset} />
    </svg>
  );
};

/** Rubber stamp that slams down on frame `at` (scale-in, slight rotation, ink texture). */
export const Stamp: React.FC<{ text: string; at: number; size?: number; color?: string; rotate?: number; style?: React.CSSProperties }> = ({
  text, at, size = 40, color = ink.red, rotate = -8, style,
}) => {
  const f = useCurrentFrame();
  if (f < at) return null;
  const t = f - at;
  const s = interpolate(t, [0, 4, 7], [2.2, 0.94, 1], { extrapolateRight: "clamp" });
  const o = interpolate(t, [0, 2], [0, 1], { extrapolateRight: "clamp" });
  return (
    <div style={{ position: "absolute", padding: `${size * 0.18}px ${size * 0.5}px`, border: `${size * 0.1}px solid ${color}`, borderRadius: size * 0.16, color,
      fontFamily: fonts.sans, fontWeight: 900, fontSize: size, letterSpacing: size * 0.06, textTransform: "uppercase", whiteSpace: "nowrap",
      transform: `rotate(${rotate}deg) scale(${s})`, opacity: o * 0.95,
      maskImage: "radial-gradient(circle at 30% 40%, black 55%, rgba(0,0,0,.55) 75%, black 95%)", WebkitMaskImage: "radial-gradient(circle at 30% 40%, black 55%, rgba(0,0,0,.55) 75%, black 95%)", ...style }}>
      {text}
    </div>
  );
};

/** Soft contact shadow under an object resting on the paper. */
export const DeskShadow: React.FC<{ w: number; x: number; y: number; strength?: number }> = ({ w, x, y, strength = 0.35 }) => (
  <div style={{ position: "absolute", left: x, top: y, width: w, height: w * 0.12, borderRadius: "50%", background: `radial-gradient(ellipse, rgba(120,150,220,${strength * 0.4}), transparent 70%)`, filter: "blur(10px)" }} />
);
