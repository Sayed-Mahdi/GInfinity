import { LayoutDashboard, Lightbulb, TrendingUp } from "lucide-react";
import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { Background } from "../components/Background";
import { Callout } from "../components/Callout";
import { BrowserFrame, Shot } from "../components/Frames";
import { Eyebrow, KineticText } from "../components/KineticText";
import { useLayout } from "../components/layout";
import { glide } from "../components/motion";
import { copy } from "../config";
import { colors } from "../theme";

/** Hero product shot: the dashboard swings into place, the camera drifts to the balance cards. */
export const Overview: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { u, vertical } = useLayout();
  const g = glide(frame, fps, 6, 45);
  const frameW = (vertical ? 1000 : 1140) * u;
  const icons = [<LayoutDashboard size={22 * u} />, <TrendingUp size={22 * u} />, <Lightbulb size={22 * u} />];

  const device = (
    <div style={{ perspective: 2200 * u }}>
      <div style={{
        transform: `rotateY(${interpolate(g, [0, 1], [-22, vertical ? 0 : -7])}deg) rotateX(${interpolate(g, [0, 1], [14, 3])}deg) translateY(${interpolate(g, [0, 1], [220 * u, 0])}px) scale(${interpolate(g, [0, 1], [0.85, 1])})`,
        opacity: g, transformStyle: "preserve-3d",
      }}>
        <BrowserFrame width={frameW}>
          <Shot src="overview.jpg" from={{ scale: 1, x: 0, y: 0 }} to={{ scale: 1.22, x: -12, y: -6 }} start={45} end={205} />
        </BrowserFrame>
      </div>
    </div>
  );
  const callouts = copy.overview.callouts.map((c, i) => (
    <Callout key={c} text={c} icon={icons[i]} delay={60 + i * 18} size={(vertical ? 30 : 26) * u} tone={[colors.accent, colors.positive, "#8b78ff"][i]} />
  ));

  return (
    <AbsoluteFill>
      <Background />
      {vertical ? (
        <AbsoluteFill style={{ alignItems: "center", paddingTop: 170 * u, gap: 60 * u }}>
          <Eyebrow text="Overview" size={26 * u} />
          <KineticText text={copy.overview.title} size={92 * u} align="center" maxWidth={940 * u} delay={8} />
          {device}
          <div style={{ display: "flex", flexDirection: "column", gap: 20 * u, alignItems: "center" }}>{callouts}</div>
        </AbsoluteFill>
      ) : (
        <AbsoluteFill style={{ flexDirection: "row", alignItems: "center", padding: `0 ${70 * u}px`, gap: 40 * u }}>
          <div style={{ width: 540 * u, flexShrink: 0, display: "flex", flexDirection: "column", gap: 34 * u, zIndex: 2 }}>
            <Eyebrow text="Overview" size={20 * u} />
            <KineticText text={copy.overview.title} size={76 * u} delay={8} />
            <div style={{ display: "flex", flexDirection: "column", gap: 18 * u, alignItems: "flex-start", marginTop: 10 * u }}>{callouts}</div>
          </div>
          {device}
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};
