/** Live phone app screens (390×844 design px) in the StalkMoney Midnight Blue style. */
import React from "react";
import { getStaticFiles, interpolate, useCurrentFrame } from "remotion";
import { colors, fonts } from "../theme";

export const MobileScreen: React.FC<{ title: string; children: React.ReactNode; right?: React.ReactNode; back?: boolean }> = ({ title, children, right, back }) => (
  <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, #0d182b 0%, #070b12 60%)", fontFamily: fonts.sans, color: colors.text }}>
    <div style={{ height: 54, display: "flex", alignItems: "flex-end", justifyContent: "space-between", padding: "0 28px 6px", fontSize: 15, fontWeight: 700 }}>
      <span>9:41</span><span style={{ letterSpacing: 2 }}>▮▮▮ ◔</span>
    </div>
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 22px 10px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        {back && <span style={{ fontSize: 26, color: colors.accent }}>‹</span>}
        <span style={{ fontSize: 28, fontWeight: 800, letterSpacing: -0.6 }}>{title}</span>
      </div>
      {right}
    </div>
    <div style={{ position: "absolute", left: 0, right: 0, top: 112, bottom: 0 }}>{children}</div>
  </div>
);

/** Absolute-positioned list row inside a phone screen. */
export const MRow: React.FC<{ y: number; left: React.ReactNode; title: string; sub?: string; right?: React.ReactNode; appear?: number; highlight?: number }> = ({
  y, left, title, sub, right, appear = 1, highlight = 0,
}) => (
  <div style={{ position: "absolute", left: 16, right: 16, top: y, height: 70, display: "flex", alignItems: "center", gap: 14, padding: "0 14px", borderRadius: 18,
    background: `rgba(61,151,255,${0.06 + 0.14 * highlight})`, border: `1px solid rgba(130,170,230,${0.12 + 0.4 * highlight})`,
    opacity: appear, transform: `translateX(${(1 - appear) * 50}px) scale(${1 + 0.02 * highlight})` }}>
    {left}
    <div style={{ flex: 1, minWidth: 0 }}>
      <div style={{ fontSize: 18, fontWeight: 700 }}>{title}</div>
      {sub && <div style={{ fontSize: 14, color: colors.muted, marginTop: 2 }}>{sub}</div>}
    </div>
    {right}
  </div>
);

/** Bottom sheet that slides up (0→1). */
export const Sheet: React.FC<{ open: number; height: number; children: React.ReactNode }> = ({ open, height, children }) => (
  <>
    <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,.5)", opacity: open }} />
    <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height, padding: "14px 22px", boxSizing: "border-box", borderRadius: "30px 30px 0 0",
      background: "linear-gradient(180deg, #19263b, #0e1626)", borderTop: "1px solid rgba(130,170,230,.3)", transform: `translateY(${(1 - open) * 110}%)`,
      boxShadow: "0 -20px 60px rgba(0,0,0,.5)", fontFamily: fonts.sans, color: colors.text }}>
      <div style={{ width: 44, height: 5, borderRadius: 9, background: "rgba(255,255,255,.25)", margin: "0 auto 16px" }} />
      {children}
    </div>
  </>
);

/** Finger tap: a soft circle that presses and ripples at (x, y) on frame `at`. */
export const Tap: React.FC<{ x: number; y: number; at: number }> = ({ x, y, at }) => {
  const f = useCurrentFrame();
  const appear = interpolate(f, [at - 12, at - 4], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const leave = interpolate(f, [at + 8, at + 16], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const r = Math.max(0, f - at);
  if (appear * leave <= 0 && r > 20) return null;
  return (
    <>
      <div style={{ position: "absolute", left: x - 26, top: y - 26, width: 52, height: 52, borderRadius: "50%", background: "rgba(255,255,255,.35)",
        border: "2px solid rgba(255,255,255,.8)", opacity: appear * leave, transform: `scale(${f >= at && f < at + 5 ? 0.8 : 1})`, zIndex: 40 }} />
      {r > 0 && r < 20 && <div style={{ position: "absolute", left: x - 26 - r * 2, top: y - 26 - r * 2, width: 52 + r * 4, height: 52 + r * 4, borderRadius: "50%",
        border: "3px solid rgba(124,192,255,.85)", opacity: 1 - r / 20, zIndex: 40 }} />}
    </>
  );
};

/** Use a screenshot if it exists in public/shots, otherwise a fallback (so renders never fail). */
export const shotOr = (name: string, fallback: string) =>
  getStaticFiles().some((s) => s.name === `shots/${name}`) ? name : fallback;
