import React from "react";
import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { colors, fonts } from "../theme";
import { glide, pop, progress } from "./motion";

// Lemniscate (infinity) path, drawn with a stroke that "writes" itself.
// The two strokes cross diagonally at the centre, like the ∞ glyph.
const INFINITY = "M 100 50 C 113 34, 140 27, 140 50 C 140 73, 113 66, 100 50 C 87 34, 60 27, 60 50 C 60 73, 87 66, 100 50 Z";

export const InfinityMark: React.FC<{ size: number; delay?: number; drawFrames?: number }> = ({ size, delay = 0, drawFrames = 40 }) => {
  const frame = useCurrentFrame();
  const draw = progress(frame, delay, delay + drawFrames);
  const glow = 0.35 + 0.25 * Math.sin(frame / 12);
  return (
    <svg width={size} height={size * 0.56} viewBox="52 18 96 64" style={{ overflow: "visible", filter: `drop-shadow(0 0 ${size * 0.08}px rgba(61,151,255,${glow}))` }}>
      <defs>
        <linearGradient id="inf" x1="0" x2="1">
          <stop offset="0" stopColor="#8cc8ff" /><stop offset="0.5" stopColor={colors.accent} /><stop offset="1" stopColor={colors.positive} />
        </linearGradient>
      </defs>
      <path d={INFINITY} fill="none" stroke="url(#inf)" strokeWidth={7} strokeLinecap="round" strokeLinejoin="round"
        pathLength={1} strokeDasharray={1} strokeDashoffset={1 - draw} />
    </svg>
  );
};

/** Infinity mark + word mark, revealed letter by letter. */
export const Logo: React.FC<{ size?: number; delay?: number; showWord?: boolean; color?: string }> = ({ size = 140, delay = 0, showWord = true, color = colors.text }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const word = "StalkMoney";
  return (
    <div style={{ display: "flex", alignItems: "center", gap: size * 0.22 }}>
      <InfinityMark size={size} delay={delay} />
      {showWord && (
        <div style={{ display: "flex", fontFamily: fonts.serif, fontSize: size * 0.62, color, letterSpacing: -size * 0.012 }}>
          {word.split("").map((ch, i) => {
            const s = pop(frame, fps, delay + 18 + i * 2.2, 16);
            return (
              <span key={i} style={{
                display: "inline-block", opacity: s,
                transform: `translateY(${interpolate(s, [0, 1], [size * 0.35, 0])}px)`,
                filter: `blur(${interpolate(s, [0, 1], [8, 0])}px)`,
              }}>{ch}</span>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const useLogoGlide = (delay = 0) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return glide(frame, fps, delay);
};
