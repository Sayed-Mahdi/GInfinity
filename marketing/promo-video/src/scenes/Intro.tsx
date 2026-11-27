import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { Background } from "../components/Background";
import { KineticText } from "../components/KineticText";
import { Logo } from "../components/Logo";
import { useLayout } from "../components/layout";
import { progress } from "../components/motion";
import { config } from "../config";

export const Intro: React.FC = () => {
  const frame = useCurrentFrame();
  const { u, vertical } = useLayout();
  const pushIn = interpolate(frame, [0, 120], [1.06, 1], { extrapolateRight: "clamp" });
  const ring = progress(frame, 0, 70);
  return (
    <AbsoluteFill>
      <Background grid />
      {/* expanding light ring behind the logo */}
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
        <div style={{
          width: 900 * u * ring, height: 900 * u * ring, borderRadius: "50%", opacity: 1 - ring * 0.85,
          border: `${2 * u}px solid rgba(61,151,255,.6)`, boxShadow: `0 0 ${80 * u}px rgba(61,151,255,.35)`,
        }} />
      </AbsoluteFill>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 46 * u, transform: `scale(${pushIn})` }}>
        <Logo size={(vertical ? 150 : 170) * u} delay={4} />
        <KineticText text={config.tagline} size={(vertical ? 54 : 60) * u} delay={50} align="center" serif={false} weight={500}
          color="#c9d6ea" maxWidth={vertical ? 900 * u : undefined} />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
