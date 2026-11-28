/**
 * Cinematic layers: animated backdrop, light leaks, bokeh particles, glow-border cards,
 * shine sweeps, flashes, speed lines and RGB glitch. All frame-driven and deterministic.
 */
import { noise2D } from "@remotion/noise";
import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { colors } from "../theme";
import { beatPulse } from "./beat";

/** Deep animated backdrop: moving aurora gradients, perspective grid and vignette. */
export const Stage: React.FC<{ hue?: "blue" | "teal" | "violet" | "magenta"; grid?: boolean; pulse?: boolean; children?: React.ReactNode }> = ({
  hue = "blue", grid = true, pulse = true, children,
}) => {
  const f = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const t = f / 30;
  const c = { blue: ["61,151,255", "57,214,170"], teal: ["57,214,170", "61,151,255"], violet: ["139,120,255", "61,151,255"], magenta: ["255,92,170", "139,120,255"] }[hue];
  const p = pulse ? beatPulse(f) : 0;
  const R = Math.max(width, height);
  const orb = (x: number, y: number, r: number, col: string, a: number) => `radial-gradient(${r}px circle at ${x}% ${y}%, rgba(${col},${a}), transparent 70%)`;
  return (
    <AbsoluteFill style={{ background: colors.bg, overflow: "hidden" }}>
      <AbsoluteFill style={{
        background: [
          orb(22 + Math.sin(t * 0.5) * 10, 28 + Math.cos(t * 0.4) * 8, R * 0.6, c[0], 0.26 + p * 0.05),
          orb(80 + Math.cos(t * 0.37) * 9, 74 + Math.sin(t * 0.45) * 9, R * 0.55, c[1], 0.14),
          orb(50, 120, R * 0.7, c[0], 0.12),
          `linear-gradient(165deg, #0c1830 0%, ${colors.bg} 55%, #04060b 100%)`,
        ].join(","),
      }} />
      {grid && (
        <AbsoluteFill style={{ perspective: 900, opacity: 0.5 + p * 0.15 }}>
          <div style={{
            position: "absolute", left: "-60%", right: "-60%", bottom: "-40%", height: "90%", transform: "rotateX(74deg)", transformOrigin: "50% 100%",
            backgroundImage: `linear-gradient(rgba(${c[0]},.2) 1px, transparent 1px), linear-gradient(90deg, rgba(${c[0]},.2) 1px, transparent 1px)`,
            backgroundSize: "90px 90px", backgroundPosition: `0 ${(f * 3) % 90}px`,
            maskImage: "linear-gradient(to top, black, transparent 80%)", WebkitMaskImage: "linear-gradient(to top, black, transparent 80%)",
          }} />
        </AbsoluteFill>
      )}
      <Particles count={36} color={`rgba(${c[0]},1)`} />
      {children}
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at center, transparent 50%, rgba(0,0,0,.6) 100%)", pointerEvents: "none" }} />
      <Grain />
    </AbsoluteFill>
  );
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

/** Glass card with an animated glowing gradient border and a shine sweep. */
export const GlowCard: React.FC<{
  w: number; h?: number; x?: number; y?: number; appear?: number; children?: React.ReactNode; style?: React.CSSProperties;
  accent?: string; shineAt?: number; radius?: number; padding?: number;
}> = ({ w, h, x = 0, y = 0, appear = 1, children, style, accent = colors.accent, shineAt, radius = 26, padding = 28 }) => {
  const f = useCurrentFrame();
  const angle = (f * 2.2) % 360;
  const shine = shineAt === undefined ? -1 : interpolate(f, [shineAt, shineAt + 24], [-40, 140], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <div style={{
      position: "absolute", left: x, top: y, width: w, height: h, borderRadius: radius, padding: 1.5,
      background: `conic-gradient(from ${angle}deg, ${accent}cc, rgba(255,255,255,.08) 25%, rgba(57,214,170,.6) 50%, rgba(255,255,255,.08) 75%, ${accent}cc)`,
      boxShadow: `0 40px 90px rgba(0,0,0,.55), 0 0 50px ${accent}33`,
      opacity: appear, transform: `translateY(${(1 - appear) * 60}px) scale(${0.92 + 0.08 * appear})`, ...style,
    }}>
      <div style={{
        position: "relative", width: "100%", height: "100%", borderRadius: radius - 1.5, overflow: "hidden", boxSizing: "border-box", padding,
        background: "linear-gradient(160deg, rgba(24,38,60,.97), rgba(11,18,30,.97))", color: colors.text,
      }}>
        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, rgba(255,255,255,.07), transparent 30%)", pointerEvents: "none" }} />
        {children}
        {shine > -40 && shine < 140 && (
          <div style={{ position: "absolute", top: 0, bottom: 0, left: `${shine}%`, width: "30%", transform: "skewX(-20deg)",
            background: "linear-gradient(100deg, transparent, rgba(255,255,255,.16), transparent)", pointerEvents: "none" }} />
        )}
      </div>
    </div>
  );
};
