/**
 * 3D devices built with CSS 3D (no WebGL): a laptop and a phone with real thickness, screen glare
 * and reflections. Put screenshots or live mock UIs inside. Screen design sizes:
 *   Laptop screen: 1280×800 px      Phone screen: 390×844 px
 * Children are laid out in those design pixels and scaled to the device size, so cursor
 * coordinates inside a screen always match the elements you place there.
 */
import React from "react";
import { Img, staticFile } from "remotion";

export const LAPTOP_W = 1280, LAPTOP_H = 800;
export const PHONE_W = 390, PHONE_H = 844;

type Pose = { rx?: number; ry?: number; rz?: number; x?: number; y?: number; z?: number; scale?: number };
const poseTransform = ({ rx = 0, ry = 0, rz = 0, x = 0, y = 0, z = 0, scale = 1 }: Pose) =>
  `translate3d(${x}px, ${y}px, ${z}px) rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(${rz}deg) scale(${scale})`;

/** Laptop: `width` is the screen width in output pixels. */
export const Laptop3D: React.FC<{ width: number; pose?: Pose; children: React.ReactNode; style?: React.CSSProperties; glare?: number }> = ({ width, pose = {}, children, style, glare = 0.5 }) => {
  const k = width / LAPTOP_W;
  const bezel = 18 * k;
  const screenH = LAPTOP_H * k;
  return (
    <div style={{ perspective: 2600, ...style }}>
      <div style={{ transformStyle: "preserve-3d", transform: poseTransform(pose), width: width + bezel * 2 }}>
        {/* lid */}
        <div style={{ position: "relative", width: width + bezel * 2, height: screenH + bezel * 2.4, borderRadius: 26 * k, padding: bezel, paddingBottom: bezel * 1.4, boxSizing: "border-box",
          background: "linear-gradient(160deg, #2b3445, #0d1119 70%)", boxShadow: `0 ${60 * k}px ${140 * k}px rgba(0,0,0,.6), 0 0 ${80 * k}px rgba(61,151,255,.18), inset 0 0 0 ${1.5 * k}px rgba(255,255,255,.12)` }}>
          <div style={{ position: "relative", width, height: screenH, borderRadius: 8 * k, overflow: "hidden", background: "#05080d" }}>
            <div style={{ width: LAPTOP_W, height: LAPTOP_H, transform: `scale(${k})`, transformOrigin: "top left", position: "relative" }}>{children}</div>
            <div style={{ position: "absolute", inset: 0, pointerEvents: "none", background: `linear-gradient(${115 + (pose.ry ?? 0) * 2}deg, rgba(255,255,255,${0.14 * glare}) 0%, transparent 38%)` }} />
          </div>
          <div style={{ position: "absolute", top: bezel * 0.35, left: "50%", width: 6 * k, height: 6 * k, borderRadius: "50%", background: "#1d2533", transform: "translateX(-50%)" }} />
        </div>
        {/* base / keyboard deck */}
        <div style={{ position: "relative", marginTop: -2 * k, marginLeft: -60 * k, width: width + bezel * 2 + 120 * k, height: 26 * k, borderRadius: `0 0 ${28 * k}px ${28 * k}px`,
          background: "linear-gradient(180deg, #8d97a8, #3c4555 40%, #161b24)", boxShadow: `0 ${30 * k}px ${50 * k}px rgba(0,0,0,.55)` }}>
          <div style={{ position: "absolute", top: 0, left: "50%", transform: "translateX(-50%)", width: 220 * k, height: 10 * k, borderRadius: `0 0 ${10 * k}px ${10 * k}px`, background: "#2a313d" }} />
        </div>
      </div>
    </div>
  );
};

/** Phone: `height` is the screen height in output pixels. Thickness is faked with stacked edge layers. */
export const Phone3D: React.FC<{ height: number; pose?: Pose; children: React.ReactNode; style?: React.CSSProperties; glare?: number }> = ({ height, pose = {}, children, style, glare = 0.5 }) => {
  const k = height / PHONE_H;
  const w = PHONE_W * k;
  const frame = 14 * k;
  const R = 58 * k;
  return (
    <div style={{ perspective: 2000, ...style }}>
      <div style={{ position: "relative", transformStyle: "preserve-3d", transform: poseTransform(pose), width: w + frame * 2, height: height + frame * 2 }}>
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} style={{ position: "absolute", inset: 0, borderRadius: R, transform: `translateZ(${-(i + 1) * 1.6 * k}px)`,
            background: i < 7 ? `linear-gradient(145deg, #5b6576, #1b212b)` : "rgba(0,0,0,.6)", boxShadow: i === 7 ? `0 ${50 * k}px ${110 * k}px rgba(0,0,0,.65)` : undefined }} />
        ))}
        <div style={{ position: "absolute", inset: 0, borderRadius: R, padding: frame, boxSizing: "border-box", background: "linear-gradient(145deg, #3a4456, #0b0f17 60%, #232c3b)",
          boxShadow: `inset 0 0 0 ${1.5 * k}px rgba(255,255,255,.14), 0 0 ${60 * k}px rgba(61,151,255,.2)` }}>
          <div style={{ position: "relative", width: w, height, borderRadius: R - frame, overflow: "hidden", background: "#05080d" }}>
            <div style={{ width: PHONE_W, height: PHONE_H, transform: `scale(${k})`, transformOrigin: "top left", position: "relative" }}>{children}</div>
            <div style={{ position: "absolute", top: 12 * k, left: "50%", transform: "translateX(-50%)", width: 118 * k, height: 34 * k, borderRadius: 99, background: "#000" }} />
            <div style={{ position: "absolute", inset: 0, pointerEvents: "none", background: `linear-gradient(${120 + (pose.ry ?? 0) * 2}deg, rgba(255,255,255,${0.16 * glare}) 0%, transparent 35%)` }} />
          </div>
        </div>
      </div>
    </div>
  );
};

/** Screenshot that fills a device screen, with an optional slow scroll (percent of height). */
export const ScreenShot: React.FC<{ src: string; scroll?: number; zoom?: number; originX?: number; originY?: number }> = ({ src, scroll = 0, zoom = 1, originX = 0, originY = 0 }) => (
  <Img src={staticFile(`shots/${src}`)} style={{ width: "100%", display: "block", transform: `translateY(${-scroll}%) scale(${zoom})`, transformOrigin: `${originX}% ${originY}%` }} />
);
