import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { Background } from "../components/Background";
import { BrowserFrame, Shot } from "../components/Frames";
import { Eyebrow, KineticText } from "../components/KineticText";
import { useLayout } from "../components/layout";
import { pop } from "../components/motion";
import { copy } from "../config";
import { colors, fonts } from "../theme";

const TILES = [
  { src: "receipts.jpg", path: "/g-suite/receipts" },
  { src: "reimbursements.jpg", path: "/g-suite/reimbursements" },
  { src: "investments.jpg", path: "/investments" },
  { src: "transactions.jpg", path: "/transactions" },
];

/** 2×2 grid of tools popping in, each with its own slow camera move. */
export const GSuite: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { u, vertical } = useLayout();
  const w = (vertical ? 470 : 560) * u;
  const gap = (vertical ? 26 : 26) * u;

  return (
    <AbsoluteFill>
      <Background hue="teal" />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: (vertical ? 170 : 70) * u, gap: 22 * u }}>
        <Eyebrow text="G Suite" size={(vertical ? 26 : 20) * u} />
        <KineticText text={copy.gsuite.title} size={(vertical ? 80 : 64) * u} align="center" maxWidth={(vertical ? 960 : 1600) * u} delay={6} />
      </AbsoluteFill>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingTop: (vertical ? 330 : 150) * u }}>
        <div style={{ display: "grid", gridTemplateColumns: `repeat(2, ${w}px)`, gap }}>
          {TILES.map((t, i) => {
            const s = pop(frame, fps, 16 + i * 8, 14);
            const dir = i % 2 === 0 ? -1 : 1;
            return (
              <div key={t.src} style={{
                opacity: s, transform: `translate(${interpolate(s, [0, 1], [dir * 120 * u, 0])}px, ${interpolate(s, [0, 1], [60 * u, 0])}px) rotate(${interpolate(s, [0, 1], [dir * 4, 0])}deg)`,
              }}>
                <BrowserFrame width={w} path={t.path}>
                  <Shot src={t.src} from={{ scale: 1.2, x: -14, y: -4 }} to={{ scale: 1.34, x: -20, y: -8 }} start={16} end={180} />
                </BrowserFrame>
                <div style={{ marginTop: 12 * u, fontFamily: fonts.sans, fontSize: 24 * u, fontWeight: 700, color: colors.muted, textAlign: "center" }}>
                  {copy.gsuite.labels[i]}
                </div>
              </div>
            );
          })}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
