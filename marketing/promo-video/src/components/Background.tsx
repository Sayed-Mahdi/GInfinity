import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { colors } from "../theme";

/** Living backdrop: drifting light blooms, a perspective grid and fine film grain. */
export const Background: React.FC<{ hue?: "blue" | "teal" | "violet"; grid?: boolean }> = ({ hue = "blue", grid = true }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const t = frame / 30;
  const tint = { blue: "61,151,255", teal: "57,214,170", violet: "139,120,255" }[hue];
  const orb = (x: number, y: number, r: number, c: string, a: number) =>
    `radial-gradient(${r}px circle at ${x}% ${y}%, rgba(${c},${a}), transparent 70%)`;
  const x1 = 25 + Math.sin(t * 0.35) * 8, y1 = 30 + Math.cos(t * 0.3) * 6;
  const x2 = 78 + Math.cos(t * 0.28) * 7, y2 = 70 + Math.sin(t * 0.33) * 8;
  const base = Math.max(width, height);

  return (
    <AbsoluteFill style={{ background: colors.bg, overflow: "hidden" }}>
      <AbsoluteFill style={{
        background: [orb(x1, y1, base * 0.55, tint, 0.22), orb(x2, y2, base * 0.5, "57,214,170", 0.09),
          `linear-gradient(160deg, ${colors.bg2} 0%, ${colors.bg} 55%, #05080d 100%)`].join(","),
      }} />
      {grid && (
        <AbsoluteFill style={{ perspective: 900, opacity: 0.55 }}>
          <div style={{
            position: "absolute", left: "-50%", right: "-50%", bottom: "-35%", height: "85%",
            transform: "rotateX(72deg)", transformOrigin: "50% 100%",
            backgroundImage: `linear-gradient(rgba(${tint},.16) 1px, transparent 1px), linear-gradient(90deg, rgba(${tint},.16) 1px, transparent 1px)`,
            backgroundSize: "80px 80px", backgroundPosition: `0 ${(frame * 1.2) % 80}px`,
            maskImage: "linear-gradient(to top, black 0%, transparent 85%)",
            WebkitMaskImage: "linear-gradient(to top, black 0%, transparent 85%)",
          }} />
        </AbsoluteFill>
      )}
      {/* film grain keeps big gradients from banding */}
      <AbsoluteFill style={{ opacity: 0.06, mixBlendMode: "overlay" }}>
        <svg width="100%" height="100%">
          <filter id="grain"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves={2} seed={frame % 7} /></filter>
          <rect width="100%" height="100%" filter="url(#grain)" />
        </svg>
      </AbsoluteFill>
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at center, transparent 55%, rgba(0,0,0,.55) 100%)" }} />
    </AbsoluteFill>
  );
};
