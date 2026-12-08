import React from "react";
import { Img, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { colors } from "../theme";
import { glide, pop, progress } from "./motion";

// StalkMoney brand artwork (public/brand/, cut from the official logo):
//   icon-on-dark.png  – the "S" mark (244×192)
//   logo-on-dark.png / logo-on-light.png – mark + "stalkmoney" wordmark (1329×240)
const ICON_RATIO = 192 / 244;
const LOGO_RATIO = 1329 / 240;

const isDark = (hex: string) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return false;
  const n = parseInt(m[1], 16);
  return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255 < 0.45;
};

/** The "S" mark. Kept under its old name so every scene picks it up. Reveals with a diagonal wipe + settle. */
export const InfinityMark: React.FC<{ size: number; delay?: number; drawFrames?: number }> = ({ size, delay = 0, drawFrames = 40 }) => {
  const frame = useCurrentFrame();
  const t = progress(frame, delay, delay + drawFrames);
  const glow = 0.25 + 0.15 * Math.sin(frame / 12);
  return (
    <Img src={staticFile("brand/icon-on-dark.png")} style={{
      width: size, height: size * ICON_RATIO, display: "block",
      clipPath: `polygon(0 100%, 0 ${100 - t * 200}%, ${t * 200}% 100%)`,
      transform: `scale(${0.85 + 0.15 * t}) rotate(${(1 - t) * -8}deg)`,
      filter: `drop-shadow(0 0 ${size * 0.06}px rgba(178,250,28,${glow}))`,
    }} />
  );
};

/** Full StalkMoney logo (mark + wordmark), wiped in left → right. `size` ≈ the mark's height scale. */
export const Logo: React.FC<{ size?: number; delay?: number; showWord?: boolean; color?: string }> = ({ size = 140, delay = 0, showWord = true, color = colors.text }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (!showWord) return <InfinityMark size={size} delay={delay} drawFrames={24} />;
  const h = size * 0.8;
  const wipe = progress(frame, delay, delay + 26);
  const settle = pop(frame, fps, delay, 18);
  return (
    <Img src={staticFile(isDark(color) ? "brand/logo-on-light.png" : "brand/logo-on-dark.png")} style={{
      height: h, width: h * LOGO_RATIO, display: "block",
      clipPath: `inset(0 ${100 - wipe * 100}% 0 0)`,
      transform: `translateY(${interpolate(settle, [0, 1], [size * 0.12, 0])}px) scale(${0.96 + 0.04 * settle})`,
    }} />
  );
};

export const useLogoGlide = (delay = 0) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return glide(frame, fps, delay);
};
