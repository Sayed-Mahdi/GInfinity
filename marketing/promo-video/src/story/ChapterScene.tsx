import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { useLayout } from "../components/layout";
import { Stage } from "./fx";
import { ChapterTag, Headline, Sub } from "./type";

/**
 * Chapter layout: chapter tag + headline + sub on one side, a fixed-size "stage" on the other.
 * The stage (default 1150×780 design px) is scaled to fit, in 16:9 and 9:16 alike, so anything
 * placed in it keeps exact coordinates (devices, cards, cursor targets).
 */
export const ChapterScene: React.FC<{
  n?: number; tag?: string; title: string; sub?: string; hue?: "blue" | "teal" | "violet" | "magenta";
  stageW?: number; stageH?: number; children: React.ReactNode; textFirst?: boolean;
}> = ({ n, tag, title, sub, hue = "blue", stageW = 1150, stageH = 780, children }) => {
  const f = useCurrentFrame();
  const { u, vertical, width, height } = useLayout();
  const textW = vertical ? width - 120 * u : 600 * u;
  const areaW = vertical ? width - 60 * u : width - textW - 230 * u;
  const areaH = vertical ? height - 800 * u : height - 120 * u;
  const scale = Math.min(areaW / stageW, areaH / stageH);
  const float = Math.sin(f / 40) * 8 * u;
  const dolly = interpolate(f, [0, 320], [1.03, 1]);
  return (
    <Stage hue={hue}>
      <AbsoluteFill style={{ flexDirection: vertical ? "column" : "row", alignItems: "center", justifyContent: vertical ? "flex-start" : "center",
        gap: (vertical ? 60 : 70) * u, padding: vertical ? `${170 * u}px ${60 * u}px 0` : `0 ${80 * u}px` }}>
        <div style={{ width: textW, flexShrink: 0, display: "flex", flexDirection: "column", gap: 26 * u, alignItems: vertical ? "center" : "flex-start" }}>
          {n !== undefined && tag && <ChapterTag n={n} label={tag} size={(vertical ? 24 : 20) * u} />}
          <Headline text={title} size={(vertical ? 86 : 74) * u} delay={4} align={vertical ? "center" : "left"} maxWidth={textW} />
          {sub && <Sub text={sub} size={(vertical ? 32 : 27) * u} align={vertical ? "center" : "left"} maxWidth={textW} />}
        </div>
        <div style={{ width: stageW * scale, height: stageH * scale, flexShrink: 0, transform: `translateY(${float}px) scale(${dolly})` }}>
          <div style={{ position: "relative", width: stageW, height: stageH, transform: `scale(${scale})`, transformOrigin: "top left" }}>{children}</div>
        </div>
      </AbsoluteFill>
    </Stage>
  );
};
