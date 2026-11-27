import React from "react";
import { Img, interpolate, staticFile, useCurrentFrame } from "remotion";
import { config } from "../config";
import { colors, fonts } from "../theme";
import { ease } from "./motion";

type Cam = { scale: number; x: number; y: number };

/**
 * App screenshot with a slow camera move ("Ken Burns"): from → to over [start, end] frames.
 * x / y are percentages of the image size to pan by.
 */
export const Shot: React.FC<{ src: string; from?: Cam; to?: Cam; start?: number; end?: number; style?: React.CSSProperties }> = ({
  src, from = { scale: 1, x: 0, y: 0 }, to = { scale: 1.08, x: 0, y: 0 }, start = 0, end = 180, style,
}) => {
  const frame = useCurrentFrame();
  const t = interpolate(frame, [start, end], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });
  const scale = from.scale + (to.scale - from.scale) * t;
  const x = from.x + (to.x - from.x) * t;
  const y = from.y + (to.y - from.y) * t;
  return (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden", ...style }}>
      <Img src={staticFile(`shots/${src}`)} style={{
        width: "100%", height: "100%", objectFit: "cover", objectPosition: "top left",
        transform: `translate(${x}%, ${y}%) scale(${scale})`, transformOrigin: "top left",
      }} />
    </div>
  );
};

/** Desktop browser window around a screenshot. Image aspect is 16:10 (1600×1000). */
export const BrowserFrame: React.FC<{ width: number; children: React.ReactNode; path?: string; style?: React.CSSProperties }> = ({
  width, children, path = "", style,
}) => {
  const bar = Math.round(width * 0.032);
  const height = width * 0.625 + bar;
  return (
    <div style={{
      width, height, borderRadius: width * 0.014, overflow: "hidden", background: colors.surface,
      border: `1px solid rgba(120,160,220,.25)`,
      boxShadow: `0 ${width * 0.04}px ${width * 0.09}px rgba(0,0,0,.55), 0 0 ${width * 0.06}px rgba(61,151,255,.18), inset 0 1px 0 rgba(255,255,255,.06)`,
      ...style,
    }}>
      <div style={{ height: bar, display: "flex", alignItems: "center", gap: bar * 0.28, padding: `0 ${bar * 0.5}px`, background: "#0c1420", borderBottom: `1px solid ${colors.border}` }}>
        {["#ff5f57", "#febc2e", "#28c840"].map((c) => <span key={c} style={{ width: bar * 0.3, height: bar * 0.3, borderRadius: "50%", background: c, opacity: 0.9 }} />)}
        <div style={{
          margin: "0 auto", height: bar * 0.6, minWidth: width * 0.28, borderRadius: bar, background: "#121d2b",
          border: `1px solid ${colors.border}`, color: colors.muted, fontFamily: fonts.sans, fontSize: bar * 0.36,
          display: "flex", alignItems: "center", justifyContent: "center", gap: bar * 0.2,
        }}>
          <span style={{ color: colors.positive }}>●</span> {config.url}{path}
        </div>
        <span style={{ width: bar * 1.2 }} />
      </div>
      <div style={{ position: "relative", width: "100%", height: width * 0.625 }}>{children}</div>
    </div>
  );
};

/** Phone body around a 390×844 screenshot. */
export const PhoneFrame: React.FC<{ height: number; src: string; style?: React.CSSProperties; scroll?: number }> = ({ height, src, style, scroll = 0 }) => {
  const width = height * (390 / 844);
  const bezel = height * 0.018;
  return (
    <div style={{
      width: width + bezel * 2, height: height + bezel * 2, borderRadius: height * 0.075, padding: bezel,
      background: "linear-gradient(145deg,#2a3446,#0b0f17 60%,#1c2433)",
      boxShadow: `0 ${height * 0.05}px ${height * 0.12}px rgba(0,0,0,.6), 0 0 ${height * 0.06}px rgba(61,151,255,.2), inset 0 0 0 1px rgba(255,255,255,.08)`,
      ...style,
    }}>
      <div style={{ position: "relative", width, height, borderRadius: height * 0.06, overflow: "hidden", background: colors.bg }}>
        <Img src={staticFile(`shots/${src}`)} style={{ width: "100%", transform: `translateY(${-scroll}%)` }} />
        <div style={{ position: "absolute", top: height * 0.012, left: "50%", transform: "translateX(-50%)", width: width * 0.3, height: height * 0.032, borderRadius: 99, background: "#000" }} />
      </div>
    </div>
  );
};
