import React from "react";
import { AbsoluteFill, interpolate } from "remotion";
import { Background } from "../components/Background";
import { Eyebrow, KineticText } from "../components/KineticText";
import { useLayout } from "../components/layout";
import { colors, fonts } from "../theme";
import { useF } from "./ui";

/**
 * Standard feature-scene layout: headline block + a "stage" where the mock UI plays.
 * The stage is designed at a fixed size (default 1100×700 px) and scaled to fit, so the same
 * scene works in 16:9 and 9:16 without separate layouts.
 */
export const StoryScene: React.FC<{
  eyebrow: string; title: string; sub?: string; hue?: "blue" | "teal" | "violet";
  stageW?: number; stageH?: number; children: React.ReactNode;
}> = ({ eyebrow, title, sub, hue = "blue", stageW = 1100, stageH = 700, children }) => {
  const { f } = useF();
  const { u, vertical, width, height } = useLayout();
  const subIn = interpolate(f, [22, 40], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  // slow parallax drift of the whole stage, for life
  const drift = interpolate(f, [0, 300], [0, -18 * u]);

  const textW = vertical ? width - 120 * u : 560 * u;
  const areaW = vertical ? width - 80 * u : width - textW - 260 * u;
  const areaH = vertical ? height - 760 * u : height - 140 * u;
  const scale = Math.min(areaW / stageW, areaH / stageH);

  const text = (
    <div style={{ width: textW, display: "flex", flexDirection: "column", gap: 26 * u, alignItems: vertical ? "center" : "flex-start", flexShrink: 0 }}>
      <Eyebrow text={eyebrow} size={(vertical ? 26 : 20) * u} />
      <KineticText text={title} size={(vertical ? 84 : 70) * u} delay={4} align={vertical ? "center" : "left"} maxWidth={textW} />
      {sub && (
        <div style={{ fontFamily: fonts.sans, fontSize: (vertical ? 34 : 28) * u, lineHeight: 1.4, color: colors.muted, opacity: subIn,
          transform: `translateY(${(1 - subIn) * 20}px)`, textAlign: vertical ? "center" : "left", maxWidth: textW }}>{sub}</div>
      )}
    </div>
  );
  const stage = (
    <div style={{ width: stageW * scale, height: stageH * scale, flexShrink: 0, transform: `translateY(${drift}px)` }}>
      <div style={{ position: "relative", width: stageW, height: stageH, transform: `scale(${scale})`, transformOrigin: "top left" }}>{children}</div>
    </div>
  );
  return (
    <AbsoluteFill>
      <Background hue={hue} />
      <AbsoluteFill style={{
        flexDirection: vertical ? "column" : "row", alignItems: "center", justifyContent: vertical ? "flex-start" : "center",
        gap: (vertical ? 70 : 80) * u, padding: vertical ? `${170 * u}px ${60 * u}px 0` : `0 ${90 * u}px`,
      }}>
        {text}{stage}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
