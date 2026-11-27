import React from "react";
import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { colors, fonts } from "../theme";
import { pop } from "./motion";

/** Frosted-glass pill with an icon, sliding in from a side. */
export const Callout: React.FC<{
  text: string; icon?: React.ReactNode; delay?: number; size?: number; from?: "left" | "right" | "bottom"; tone?: string;
  style?: React.CSSProperties;
}> = ({ text, icon, delay = 0, size = 26, from = "left", tone = colors.accent, style }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = pop(frame, fps, delay, 13);
  const dist = size * 3;
  const offset = from === "left" ? `translateX(${interpolate(s, [0, 1], [-dist, 0])}px)`
    : from === "right" ? `translateX(${interpolate(s, [0, 1], [dist, 0])}px)` : `translateY(${interpolate(s, [0, 1], [dist, 0])}px)`;
  return (
    <div style={{
      display: "inline-flex", alignItems: "center", gap: size * 0.55, padding: `${size * 0.55}px ${size * 0.9}px ${size * 0.55}px ${size * 0.6}px`,
      borderRadius: size * 2, background: "rgba(16,25,37,.72)", border: "1px solid rgba(140,180,240,.22)",
      backdropFilter: "blur(18px)", WebkitBackdropFilter: "blur(18px)",
      boxShadow: `0 ${size * 0.5}px ${size * 1.4}px rgba(0,0,0,.45), inset 0 1px 0 rgba(255,255,255,.07)`,
      fontFamily: fonts.sans, fontSize: size, fontWeight: 600, color: colors.text, whiteSpace: "nowrap",
      opacity: s, transform: `${offset} scale(${interpolate(s, [0, 1], [0.9, 1])})`, ...style,
    }}>
      <span style={{
        width: size * 1.55, height: size * 1.55, borderRadius: "50%", display: "grid", placeItems: "center",
        background: `radial-gradient(circle at 30% 30%, ${tone}, ${tone}66)`, color: "#fff", boxShadow: `0 0 ${size}px ${tone}66`,
      }}>{icon}</span>
      {text}
    </div>
  );
};

/** Animated number, e.g. $0 → $353.64. */
export const Counter: React.FC<{ value: number; delay?: number; duration?: number; prefix?: string; decimals?: number; style?: React.CSSProperties }> = ({
  value, delay = 0, duration = 45, prefix = "$", decimals = 2, style,
}) => {
  const frame = useCurrentFrame();
  const t = interpolate(frame, [delay, delay + duration], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const eased = 1 - Math.pow(1 - t, 3);
  const n = value * eased;
  return <span style={{ fontVariantNumeric: "tabular-nums", ...style }}>{prefix}{n.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}</span>;
};
