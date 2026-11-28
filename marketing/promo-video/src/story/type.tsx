/** Kinetic typography: beat slams, masked line reveals with highlight swipes, chapter tags. */
import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { accentGradient, colors, fonts } from "../theme";
import { ease } from "../components/motion";

const parse = (text: string) => {
  let hi = false;
  return text.split(" ").map((raw) => {
    const open = raw.startsWith("*"), close = raw.endsWith("*");
    if (open) hi = true;
    const w = { w: raw.replace(/\*/g, ""), hi };
    if (close) hi = false;
    return w;
  });
};

/** Words rise from behind a mask, one after another; *starred* words get the accent gradient + a swipe bar. */
export const Headline: React.FC<{ text: string; size: number; delay?: number; stagger?: number; align?: "left" | "center"; maxWidth?: number; serif?: boolean; color?: string }> = ({
  text, size, delay = 0, stagger = 2.5, align = "left", maxWidth, serif = false, color = colors.text,
}) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const words = parse(text);
  return (
    <div style={{ display: "flex", flexWrap: "wrap", justifyContent: align === "center" ? "center" : "flex-start", columnGap: size * 0.24, rowGap: size * 0.02, maxWidth,
      fontFamily: serif ? fonts.serif : fonts.sans, fontWeight: serif ? 400 : 800, fontSize: size, lineHeight: 1.06, letterSpacing: serif ? -size * 0.01 : -size * 0.035, color }}>
      {words.map(({ w, hi }, i) => {
        const s = spring({ frame: f, fps, delay: delay + i * stagger, config: { damping: 16, stiffness: 140, mass: 0.6 } });
        const bar = interpolate(f, [delay + i * stagger + 6, delay + i * stagger + 16], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });
        return (
          <span key={i} style={{ position: "relative", display: "inline-block", overflow: "hidden", paddingBottom: size * 0.1, marginBottom: -size * 0.06 }}>
            {hi && <span style={{ position: "absolute", left: -size * 0.06, right: -size * 0.06, bottom: size * 0.12, height: size * 0.28, borderRadius: size * 0.06,
              background: "linear-gradient(90deg, rgba(61,151,255,.35), rgba(57,214,170,.35))", transform: `scaleX(${bar})`, transformOrigin: "left" }} />}
            <span style={{ position: "relative", display: "inline-block", transform: `translateY(${(1 - s) * 110}%)`,
              ...(hi ? { backgroundImage: accentGradient, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent", fontStyle: serif ? "italic" : "normal" } : {}) }}>{w}</span>
          </span>
        );
      })}
    </div>
  );
};

/** Giant words that slam in one per beat (scale-down + blur + shake), for hooks and punchlines. */
export const Slam: React.FC<{ words: string[]; size: number; start?: number; every?: number; color?: string; accentIndex?: number[] }> = ({
  words, size, start = 0, every = 15, color = colors.text, accentIndex = [],
}) => {
  const f = useCurrentFrame();
  const idx = Math.min(words.length - 1, Math.floor((f - start) / every));
  if (f < start) return null;
  const local = (f - start) % every;
  const s = interpolate(local, [0, 5], [1.7, 1], { extrapolateRight: "clamp", easing: ease });
  const blur = interpolate(local, [0, 4], [14, 0], { extrapolateRight: "clamp" });
  const shake = local < 4 ? (4 - local) * 3 : 0;
  const hi = accentIndex.includes(idx);
  return (
    <div style={{ fontFamily: fonts.sans, fontWeight: 900, fontSize: size, letterSpacing: -size * 0.04, textAlign: "center", lineHeight: 1,
      transform: `scale(${s}) translate(${shake}px, ${-shake}px)`, filter: `blur(${blur}px)`,
      ...(hi ? { backgroundImage: accentGradient, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" } : { color }) }}>
      {words[idx]}
    </div>
  );
};

/** "01 — SEE EVERYTHING" chapter tag with a drawing line. */
export const ChapterTag: React.FC<{ n: number; label: string; size?: number; delay?: number }> = ({ n, label, size = 24, delay = 0 }) => {
  const f = useCurrentFrame();
  const t = interpolate(f, [delay, delay + 16], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });
  return (
    <div style={{ display: "flex", alignItems: "center", gap: size * 0.7, fontFamily: fonts.sans, fontWeight: 800, letterSpacing: size * 0.25, fontSize: size, color: colors.accent, opacity: t }}>
      <span style={{ fontVariantNumeric: "tabular-nums", color: colors.text, opacity: 0.9 }}>{String(n).padStart(2, "0")}</span>
      <span style={{ width: size * 3 * t, height: 3, borderRadius: 3, background: accentGradient }} />
      <span style={{ transform: `translateX(${(1 - t) * 20}px)` }}>{label.toUpperCase()}</span>
    </div>
  );
};

/** Supporting line under a headline. */
export const Sub: React.FC<{ text: string; size: number; delay?: number; align?: "left" | "center"; maxWidth?: number }> = ({ text, size, delay = 18, align = "left", maxWidth }) => {
  const f = useCurrentFrame();
  const t = interpolate(f, [delay, delay + 14], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });
  return <div style={{ fontFamily: fonts.sans, fontSize: size, lineHeight: 1.4, color: colors.muted, opacity: t, transform: `translateY(${(1 - t) * 16}px)`, textAlign: align, maxWidth }}>{text}</div>;
};
