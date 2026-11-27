import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { Background } from "../components/Background";
import { BrowserFrame, Shot } from "../components/Frames";
import { Eyebrow, KineticText } from "../components/KineticText";
import { useLayout } from "../components/layout";
import { ease } from "../components/motion";
import { copy } from "../config";
import { colors, fonts } from "../theme";

const THEMES = ["overview.jpg", "theme-carbon-signal-dark-overview.jpg", "theme-cobalt-pop-dark-overview.jpg", "theme-midnight-blue-light-overview.jpg"];
const ACCENTS = [colors.accent, colors.lime, "#4f7dff", "#1768ce"];

/** Cover-flow carousel through the four designs. */
export const Themes: React.FC = () => {
  const frame = useCurrentFrame();
  const { u, vertical } = useLayout();
  // glide from theme 0 → 3, pausing on each
  const stops = [0, 1, 2, 3];
  let active = 0;
  stops.forEach((s, i) => {
    if (i === 0) return;
    const start = 20 + (i - 1) * 36;
    active += interpolate(frame, [start, start + 18], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease }) * (s - stops[i - 1]);
  });
  const w = (vertical ? 760 : 980) * u;
  const nameIndex = Math.round(active);

  return (
    <AbsoluteFill>
      <Background />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: (vertical ? 200 : 80) * u, gap: 22 * u }}>
        <Eyebrow text="4 designs · light and dark" size={(vertical ? 26 : 20) * u} />
        <KineticText text={copy.themes.title} size={(vertical ? 100 : 84) * u} align="center" delay={4} />
      </AbsoluteFill>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", perspective: 2400 * u, paddingTop: (vertical ? 120 : 170) * u }}>
        {THEMES.map((src, i) => {
          const p = i - active;
          const abs = Math.abs(p);
          return (
            <div key={src} style={{
              position: "absolute", zIndex: 10 - Math.round(abs * 2), opacity: interpolate(abs, [0, 1.6, 2.4], [1, 0.75, 0], { extrapolateRight: "clamp" }),
              transform: `translateX(${p * w * (vertical ? 0.55 : 0.62)}px) translateZ(${-abs * 260 * u}px) rotateY(${-p * 32}deg)`,
              filter: `brightness(${1 - Math.min(abs, 1) * 0.35})`,
            }}>
              <BrowserFrame width={w}><Shot src={src} from={{ scale: 1, x: 0, y: 0 }} to={{ scale: 1, x: 0, y: 0 }} /></BrowserFrame>
            </div>
          );
        })}
      </AbsoluteFill>
      <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: (vertical ? 260 : 70) * u }}>
        <div style={{
          fontFamily: fonts.sans, fontSize: 34 * u, fontWeight: 700, color: ACCENTS[nameIndex], padding: `${12 * u}px ${30 * u}px`,
          borderRadius: 99, border: `1px solid ${ACCENTS[nameIndex]}66`, background: "rgba(10,16,26,.7)",
        }}>{copy.themes.names[nameIndex]}</div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
