import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { Background } from "../components/Background";
import { Logo } from "../components/Logo";
import { useLayout } from "../components/layout";
import { fadeOut, pop } from "../components/motion";
import { config } from "../config";
import { accentGradient, colors, fonts } from "../theme";

/** Logo, call to action with a light sweep, web address, then fade to black. */
export const Outro: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const { u, vertical } = useLayout();
  const btn = pop(frame, fps, 40, 12);
  const sub = pop(frame, fps, 58, 20);
  const sweep = interpolate(frame, [60, 100], [-120, 220], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

  return (
    <AbsoluteFill style={{ opacity: fadeOut(frame, durationInFrames, 20) }}>
      <Background grid />
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 56 * u }}>
        <Logo size={(vertical ? 140 : 150) * u} delay={0} />
        <div style={{
          position: "relative", overflow: "hidden", padding: `${30 * u}px ${70 * u}px`, borderRadius: 99, background: accentGradient,
          fontFamily: fonts.sans, fontSize: (vertical ? 52 : 46) * u, fontWeight: 800, color: "#04101f", letterSpacing: -0.5 * u,
          boxShadow: `0 ${20 * u}px ${70 * u}px rgba(61,151,255,.45)`, opacity: btn,
          transform: `scale(${interpolate(btn, [0, 1], [0.6, 1])})`,
        }}>
          {config.cta}
          <div style={{
            position: "absolute", top: 0, bottom: 0, left: `${sweep}%`, width: "40%",
            background: "linear-gradient(100deg, transparent, rgba(255,255,255,.65), transparent)", transform: "skewX(-20deg)",
          }} />
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14 * u, opacity: sub, transform: `translateY(${interpolate(sub, [0, 1], [30 * u, 0])}px)` }}>
          <div style={{ fontFamily: fonts.sans, fontSize: (vertical ? 46 : 40) * u, fontWeight: 600, color: colors.text, letterSpacing: 1 * u }}>{config.url}</div>
          <div style={{ fontFamily: fonts.sans, fontSize: (vertical ? 30 : 26) * u, color: colors.muted }}>{config.ctaSub}</div>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
