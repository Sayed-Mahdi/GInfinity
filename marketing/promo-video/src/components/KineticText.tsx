import React from "react";
import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { accentGradient, colors, fonts } from "../theme";
import { pop } from "./motion";

/**
 * Headline that rises in word by word with a soft blur.
 * Words wrapped in *stars* get the accent gradient: "Every balance. *One dashboard.*"
 */
export const KineticText: React.FC<{
  text: string; size: number; delay?: number; stagger?: number; serif?: boolean;
  align?: "left" | "center"; maxWidth?: number; color?: string; weight?: number;
}> = ({ text, size, delay = 0, stagger = 3, serif = true, align = "left", maxWidth, color = colors.text, weight }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const words: { w: string; hi: boolean }[] = [];
  let hi = false;
  for (const raw of text.split(" ")) {
    const opens = raw.startsWith("*");
    const closes = raw.endsWith("*");
    const w = raw.replace(/\*/g, "");
    if (opens) hi = true;
    words.push({ w, hi });
    if (closes) hi = false;
  }
  return (
    <div style={{
      fontFamily: serif ? fonts.serif : fonts.sans, fontSize: size, lineHeight: 1.08, color,
      fontWeight: weight ?? (serif ? 400 : 700), letterSpacing: serif ? -size * 0.015 : -size * 0.025,
      textAlign: align, maxWidth, display: "flex", flexWrap: "wrap",
      justifyContent: align === "center" ? "center" : "flex-start", columnGap: size * 0.26,
    }}>
      {words.map(({ w, hi }, i) => {
        const s = pop(frame, fps, delay + i * stagger, 15);
        return (
          <span key={i} style={{ display: "inline-block", overflow: "visible", paddingBottom: size * 0.08 }}>
            <span style={{
              display: "inline-block", opacity: s,
              transform: `translateY(${interpolate(s, [0, 1], [size * 0.55, 0])}px) rotate(${interpolate(s, [0, 1], [3, 0])}deg)`,
              filter: `blur(${interpolate(s, [0, 1], [10, 0])}px)`,
              ...(hi ? { backgroundImage: accentGradient, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent", fontStyle: serif ? "italic" : "normal" } : {}),
            }}>{w}</span>
          </span>
        );
      })}
    </div>
  );
};

/** Small all-caps label above headlines. */
export const Eyebrow: React.FC<{ text: string; delay?: number; size?: number }> = ({ text, delay = 0, size = 22 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = pop(frame, fps, delay, 20);
  return (
    <div style={{
      fontFamily: fonts.sans, fontSize: size, fontWeight: 700, letterSpacing: size * 0.22, textTransform: "uppercase",
      color: colors.accent, opacity: s, transform: `translateX(${interpolate(s, [0, 1], [-30, 0])}px)`,
      display: "flex", alignItems: "center", gap: size * 0.6,
    }}>
      <span style={{ width: size * 2 * s, height: 2, background: colors.accent, display: "inline-block" }} />
      {text}
    </div>
  );
};
