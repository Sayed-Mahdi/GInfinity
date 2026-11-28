/**
 * "The Ledger" look: warm ruled paper, black ink, a highlighter, rubber stamps and one
 * continuous ink line that runs through the film. GInfinity follows your money's paper trail.
 */
import { evolvePath } from "@remotion/paths";
import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { fonts } from "../theme";

export const ink = {
  paper: "#F3EFE6",
  paperDeep: "#E9E3D6",
  ink: "#101318",
  inkSoft: "#4A5260",
  rule: "rgba(90,120,170,.16)",
  margin: "rgba(214,80,70,.35)",
  blue: "#1F5EFF",
  green: "#0F9D74",
  red: "#D93A35",
  marker: "rgba(255,212,0,.6)",
  markerBlue: "rgba(31,94,255,.18)",
};

/** Ledger paper background: ruled lines, a red margin, soft vignette and fibre texture. */
export const Paper: React.FC<{ children?: React.ReactNode; margin?: boolean; tint?: string }> = ({ children, margin = true, tint }) => {
  const f = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const rule = Math.round(Math.min(width, height) / 22);
  const drift = (f * 0.25) % rule; // the paper slides up very slowly: alive, never static
  return (
    <AbsoluteFill style={{ background: ink.paper, overflow: "hidden" }}>
      <AbsoluteFill style={{ backgroundImage: `linear-gradient(${ink.rule} 1px, transparent 1px)`, backgroundSize: `100% ${rule}px`, backgroundPosition: `0 ${-drift}px` }} />
      {margin && <div style={{ position: "absolute", top: 0, bottom: 0, left: width * 0.07, width: 2, background: ink.margin }} />}
      {tint && <AbsoluteFill style={{ background: tint }} />}
      <AbsoluteFill style={{ opacity: 0.35, mixBlendMode: "multiply" }}>
        <svg width="100%" height="100%"><filter id="fibre"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves={3} seed={3} /><feColorMatrix values="0 0 0 0 .55  0 0 0 0 .5  0 0 0 0 .42  0 0 0 .18 0" /></filter><rect width="100%" height="100%" filter="url(#fibre)" /></svg>
      </AbsoluteFill>
      {children}
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at center, transparent 60%, rgba(60,45,20,.16) 100%)", pointerEvents: "none" }} />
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
      transform: `rotate(${rotate}deg) scale(${s})`, opacity: o * 0.88, mixBlendMode: "multiply",
      maskImage: "radial-gradient(circle at 30% 40%, black 55%, rgba(0,0,0,.55) 75%, black 95%)", WebkitMaskImage: "radial-gradient(circle at 30% 40%, black 55%, rgba(0,0,0,.55) 75%, black 95%)", ...style }}>
      {text}
    </div>
  );
};

/** Soft contact shadow under an object resting on the paper. */
export const DeskShadow: React.FC<{ w: number; x: number; y: number; strength?: number }> = ({ w, x, y, strength = 0.35 }) => (
  <div style={{ position: "absolute", left: x, top: y, width: w, height: w * 0.12, borderRadius: "50%", background: `radial-gradient(ellipse, rgba(40,30,10,${strength}), transparent 70%)`, filter: "blur(8px)" }} />
);
