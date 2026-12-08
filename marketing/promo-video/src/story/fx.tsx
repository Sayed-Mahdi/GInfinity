/**
 * Cinematic layers: animated backdrop, light leaks, bokeh particles, glow-border cards,
 * shine sweeps, flashes, speed lines and RGB glitch. All frame-driven and deterministic.
 */
import { noise2D } from "@remotion/noise";
import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { colors } from "../theme";
import { Paper } from "./paper";

/** Scene backdrop: "The Ledger" paper (hue/grid/pulse kept for compatibility; each hue adds a faint wash). */
export const Stage: React.FC<{ hue?: "blue" | "teal" | "violet" | "magenta"; grid?: boolean; pulse?: boolean; children?: React.ReactNode }> = ({ hue = "blue", children }) => {
  const wash = { blue: "radial-gradient(ellipse at 50% 110%, rgba(61,139,255,.10), transparent 60%)", teal: "radial-gradient(ellipse at 50% 110%, rgba(43,217,160,.08), transparent 60%)", violet: "radial-gradient(ellipse at 50% 110%, rgba(140,110,255,.10), transparent 60%)", magenta: "radial-gradient(ellipse at 50% 110%, rgba(255,77,79,.10), transparent 60%)" }[hue];
  return <Paper tint={wash}>{children}</Paper>;
};

/** Floating bokeh dust that drifts with Perlin noise. */
export const Particles: React.FC<{ count?: number; color?: string }> = ({ count = 30, color = "rgba(124,192,255,1)" }) => {
  const f = useCurrentFrame();
  const { width, height } = useVideoConfig();
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {Array.from({ length: count }, (_, i) => {
        const x = ((noise2D("px", i, f / 400) + 1) / 2) * width;
        const y = ((noise2D("py", f / 400, i) + 1) / 2) * height;
        const size = 2 + ((i * 37) % 7);
        const tw = 0.25 + 0.5 * ((Math.sin(f / 18 + i) + 1) / 2);
        return <div key={i} style={{ position: "absolute", left: x, top: y, width: size, height: size, borderRadius: "50%", background: color,
          opacity: tw * (i % 3 === 0 ? 0.9 : 0.4), filter: `blur(${i % 4 === 0 ? 3 : 0.5}px)`, boxShadow: `0 0 ${size * 3}px ${color}` }} />;
      })}
    </AbsoluteFill>
  );
};

export const Grain: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ opacity: 0.07, mixBlendMode: "overlay", pointerEvents: "none" }}>
      <svg width="100%" height="100%"><filter id="g2"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves={2} seed={f % 9} /></filter><rect width="100%" height="100%" filter="url(#g2)" /></svg>
    </AbsoluteFill>
  );
};

/** Warm/cool light leak sweeping across the frame between `from` and `to`. */
export const LightLeak: React.FC<{ from: number; to: number; color?: string }> = ({ from, to, color = "255,170,90" }) => {
  const f = useCurrentFrame();
  const t = interpolate(f, [from, to], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  if (t <= 0 || t >= 1) return null;
  const a = Math.sin(t * Math.PI);
  return (
    <AbsoluteFill style={{ mixBlendMode: "screen", pointerEvents: "none", opacity: a * 0.45,
      background: `radial-gradient(ellipse 60% 90% at ${-20 + t * 140}% 40%, rgba(${color},.55), transparent 60%), radial-gradient(ellipse 40% 60% at ${110 - t * 120}% 80%, rgba(61,151,255,.35), transparent 60%)` }} />
  );
};

/** White (or tinted) flash that decays, e.g. on a drop or a cut. */
/** Soft accent glow on a hit. Capped low and tinted blue so it never glares (no white flashes). */
export const Flash: React.FC<{ at: number; length?: number; color?: string; strength?: number }> = ({ at, length = 10, color = "rgba(61,151,255,1)", strength = 0.8 }) => {
  const f = useCurrentFrame();
  const peak = Math.min(strength, 1) * 0.14;
  const o = interpolate(f, [at, at + 4, at + length + 8], [0, peak, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return o > 0 ? <AbsoluteFill style={{ background: color, opacity: o, pointerEvents: "none" }} /> : null;
};

/** Radial speed lines for whip moments. */
export const SpeedLines: React.FC<{ at: number; length?: number }> = ({ at, length = 14 }) => {
  const f = useCurrentFrame();
  const t = interpolate(f, [at, at + length], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  if (t <= 0 || t >= 1) return null;
  return (
    <AbsoluteFill style={{ pointerEvents: "none", opacity: Math.sin(t * Math.PI) * 0.18,
      background: "repeating-conic-gradient(from 0deg at 50% 50%, rgba(255,255,255,.22) 0deg 1.2deg, transparent 1.2deg 9deg)",
      maskImage: "radial-gradient(circle, transparent 25%, black 70%)", WebkitMaskImage: "radial-gradient(circle, transparent 25%, black 70%)" }} />
  );
};

/** RGB-split glitch around a frame: wraps content and duplicates it in red/cyan while active. */
export const Glitch: React.FC<{ at: number; length?: number; children: React.ReactNode }> = ({ at, length = 10, children }) => {
  const f = useCurrentFrame();
  const on = f >= at && f < at + length;
  if (!on) return <>{children}</>;
  const k = noise2D("gl", f, 0) * 8;  // mild jitter, no strobe
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ transform: `translateX(${k}px)`, filter: "drop-shadow(-2px 0 0 rgba(255,0,90,.3)) drop-shadow(2px 0 0 rgba(0,220,255,.3))" }}>{children}</AbsoluteFill>
      <AbsoluteFill style={{ background: "repeating-linear-gradient(0deg, rgba(255,255,255,.08) 0 2px, transparent 2px 5px)", mixBlendMode: "overlay" }} />
    </AbsoluteFill>
  );
};

/** App panel resting on the paper: dark like the app, hairline border, soft real shadow. */
export const GlowCard: React.FC<{
  w: number; h?: number; x?: number; y?: number; appear?: number; children?: React.ReactNode; style?: React.CSSProperties;
  accent?: string; shineAt?: number; radius?: number; padding?: number;
}> = ({ w, h, x = 0, y = 0, appear = 1, children, style, accent = colors.accent, radius = 24, padding = 28 }) => (
  <div style={{
    position: "absolute", left: x, top: y, width: w, height: h, borderRadius: radius, overflow: "hidden", boxSizing: "border-box", padding,
    background: "linear-gradient(170deg, #161b26, #0b0e15)", color: colors.text, border: "1px solid rgba(255,255,255,.10)",
    boxShadow: `0 1px 0 rgba(255,255,255,.08) inset, 0 40px 80px -30px rgba(0,0,0,.9), 0 0 0 1px rgba(0,0,0,.6)`,
    opacity: appear, transform: `translateY(${(1 - appear) * 40}px) rotate(${(1 - appear) * -2}deg)`, ...style,
  }}>
    <div style={{ position: "absolute", left: 0, top: 0, right: 0, height: 3, background: accent, opacity: 0.9 }} />
    {children}
  </div>
);
