import { Check, ShieldCheck } from "lucide-react";
import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { Background } from "../components/Background";
import { KineticText } from "../components/KineticText";
import { useLayout } from "../components/layout";
import { pop } from "../components/motion";
import { copy } from "../config";
import { colors, fonts } from "../theme";

/** Shield with radiating rings, then three privacy promises tick in. */
export const Security: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { u, vertical } = useLayout();
  const shield = pop(frame, fps, 2, 11);

  const shieldEl = (
    <div style={{ position: "relative", width: 320 * u, height: 320 * u, display: "grid", placeItems: "center" }}>
      {[0, 1, 2].map((i) => {
        const t = ((frame + i * 20) % 60) / 60;
        return <div key={i} style={{
          position: "absolute", width: 200 * u + t * 260 * u, height: 200 * u + t * 260 * u, borderRadius: "50%",
          border: `${2 * u}px solid ${colors.positive}`, opacity: (1 - t) * 0.5 * shield,
        }} />;
      })}
      <div style={{
        width: 210 * u, height: 210 * u, borderRadius: 60 * u, display: "grid", placeItems: "center",
        background: "radial-gradient(circle at 30% 25%, #4fe3bb, #0f7a5c)", boxShadow: `0 0 ${90 * u}px rgba(57,214,170,.45)`,
        transform: `scale(${shield}) rotate(${interpolate(shield, [0, 1], [-20, 0])}deg)`,
      }}>
        <ShieldCheck size={120 * u} color="#03140f" strokeWidth={1.8} />
      </div>
    </div>
  );

  const points = (
    <div style={{ display: "flex", flexDirection: "column", gap: 26 * u }}>
      {copy.security.points.map((p, i) => {
        const s = pop(frame, fps, 30 + i * 14, 14);
        return (
          <div key={p} style={{
            display: "flex", alignItems: "center", gap: 22 * u, opacity: s, transform: `translateX(${interpolate(s, [0, 1], [60 * u, 0])}px)`,
            fontFamily: fonts.sans, fontSize: (vertical ? 38 : 36) * u, fontWeight: 600, color: colors.text,
          }}>
            <span style={{ width: 50 * u, height: 50 * u, borderRadius: "50%", display: "grid", placeItems: "center", background: "rgba(57,214,170,.15)", border: `1px solid ${colors.positive}` }}>
              <Check size={30 * u} color={colors.positive} strokeWidth={3} />
            </span>
            {p}
          </div>
        );
      })}
    </div>
  );

  return (
    <AbsoluteFill>
      <Background hue="teal" />
      <AbsoluteFill style={{
        flexDirection: vertical ? "column" : "row", alignItems: "center", justifyContent: "center", gap: (vertical ? 70 : 110) * u,
      }}>
        {shieldEl}
        <div style={{ display: "flex", flexDirection: "column", gap: 44 * u, alignItems: vertical ? "center" : "flex-start" }}>
          <KineticText text={copy.security.title} size={(vertical ? 100 : 92) * u} delay={10} align={vertical ? "center" : "left"} />
          {points}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
