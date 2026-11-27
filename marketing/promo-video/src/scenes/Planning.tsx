import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { Background } from "../components/Background";
import { BrowserFrame, Shot } from "../components/Frames";
import { Eyebrow, KineticText } from "../components/KineticText";
import { useLayout } from "../components/layout";
import { pop } from "../components/motion";
import { copy } from "../config";
import { colors, fonts } from "../theme";

const SHOTS = ["analytics.jpg", "budgets.jpg", "goals.jpg"];
const PATHS = ["/analytics", "/budgets", "/goals"];

/** Three windows fan out like cards. In vertical they stack. */
export const Planning: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { u, vertical } = useLayout();
  const w = (vertical ? 720 : 680) * u;

  return (
    <AbsoluteFill>
      <Background hue="violet" />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: (vertical ? 170 : 90) * u, gap: 24 * u }}>
        <Eyebrow text="Plan" size={(vertical ? 26 : 20) * u} />
        <KineticText text={copy.planning.title} size={(vertical ? 86 : 72) * u} align="center" maxWidth={(vertical ? 940 : 1500) * u} delay={6} />
      </AbsoluteFill>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingTop: (vertical ? 260 : 200) * u }}>
        {SHOTS.map((src, i) => {
          const s = pop(frame, fps, 18 + i * 10, 15);
          const k = i - 1; // -1, 0, 1
          const float = Math.sin(frame / 20 + i * 1.7) * 8 * u;
          const transform = vertical
            ? `translate(${k * 30 * u}px, ${k * 450 * u + float}px) rotate(${k * 2}deg) scale(${interpolate(s, [0, 1], [0.6, 0.8])})`
            : `translate(${k * 560 * u * s}px, ${Math.abs(k) * 50 * u + float}px) rotate(${k * 7 * s}deg) scale(${interpolate(s, [0, 1], [0.7, k === 0 ? 1.06 : 0.96])})`;
          return (
            <div key={src} style={{ position: "absolute", opacity: s, transform, zIndex: k === 0 ? 3 : 1 }}>
              <BrowserFrame width={w} path={PATHS[i]}>
                <Shot src={src} from={{ scale: 1.25, x: -16, y: 0 }} to={{ scale: 1.4, x: -22, y: -6 }} start={20} end={180} />
              </BrowserFrame>
              <div style={{
                marginTop: 18 * u, textAlign: "center", fontFamily: fonts.sans, fontSize: 28 * u, fontWeight: 700,
                color: [colors.accent, colors.positive, "#b6a9ff"][i], letterSpacing: 1 * u,
              }}>{copy.planning.labels[i]}</div>
            </div>
          );
        })}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
