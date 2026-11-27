import React from "react";
import { AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Background } from "../components/Background";
import { Counter } from "../components/Callout";
import { BrowserFrame, Shot } from "../components/Frames";
import { Eyebrow, KineticText } from "../components/KineticText";
import { useLayout } from "../components/layout";
import { glide, pop } from "../components/motion";
import { copy } from "../config";
import { colors, fonts } from "../theme";

const LOGOS = [
  { file: "netflix.svg", name: "Netflix", price: "$15.49" },
  { file: "spotify.svg", name: "Spotify", price: "$10.99" },
  { file: "icloud.svg", name: "iCloud+", price: "$2.99" },
];

/** Camera dives into the subscription list; the yearly total counts up next to it. */
export const Subscriptions: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { u, vertical } = useLayout();
  const g = glide(frame, fps, 4, 40);

  const stat = (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 * u, alignItems: vertical ? "center" : "flex-start" }}>
      <div style={{ fontFamily: fonts.sans, fontWeight: 800, fontSize: (vertical ? 130 : 120) * u, letterSpacing: -4 * u, color: colors.text, lineHeight: 1 }}>
        <Counter value={copy.subscriptions.stat} delay={30} duration={50} />
      </div>
      <div style={{ fontFamily: fonts.sans, fontSize: 30 * u, color: colors.muted }}>{copy.subscriptions.statLabel}</div>
      <div style={{ display: "flex", flexDirection: "column", gap: 14 * u, marginTop: 20 * u }}>
        {LOGOS.map((l, i) => {
          const s = pop(frame, fps, 60 + i * 12, 13);
          return (
            <div key={l.name} style={{
              display: "flex", alignItems: "center", gap: 18 * u, padding: `${14 * u}px ${22 * u}px`, width: 460 * u, borderRadius: 18 * u,
              background: "rgba(16,25,37,.8)", border: `1px solid ${colors.border}`, opacity: s,
              transform: `translateX(${interpolate(s, [0, 1], [80 * u, 0])}px)`, fontFamily: fonts.sans, color: colors.text,
            }}>
              <div style={{ width: 52 * u, height: 52 * u, borderRadius: 12 * u, background: "#0b111b", display: "grid", placeItems: "center", border: `1px solid ${colors.border}` }}>
                <Img src={staticFile(`logos/${l.file}`)} style={{ width: 30 * u, height: 30 * u }} />
              </div>
              <span style={{ fontSize: 28 * u, fontWeight: 600, flex: 1 }}>{l.name}</span>
              <span style={{ fontSize: 26 * u, color: colors.muted, fontVariantNumeric: "tabular-nums" }}>{l.price}/mo</span>
            </div>
          );
        })}
      </div>
    </div>
  );

  const device = (
    <div style={{ opacity: g, transform: `translateY(${interpolate(g, [0, 1], [120 * u, 0])}px)` }}>
      <BrowserFrame width={(vertical ? 980 : 1080) * u} path="/subscriptions">
        <Shot src="subscriptions.jpg" from={{ scale: 1, x: 0, y: 0 }} to={{ scale: 1.55, x: -18, y: -36 }} start={20} end={160} />
      </BrowserFrame>
    </div>
  );

  return (
    <AbsoluteFill>
      <Background />
      {vertical ? (
        <AbsoluteFill style={{ alignItems: "center", paddingTop: 170 * u, gap: 50 * u }}>
          <Eyebrow text="Subscriptions" size={26 * u} />
          <KineticText text={copy.subscriptions.title} size={86 * u} align="center" maxWidth={940 * u} delay={6} />
          {device}
          {stat}
        </AbsoluteFill>
      ) : (
        <AbsoluteFill style={{ flexDirection: "row", alignItems: "center", padding: `0 ${90 * u}px`, gap: 80 * u }}>
          {device}
          <div style={{ display: "flex", flexDirection: "column", gap: 30 * u, width: 620 * u }}>
            <Eyebrow text="Subscriptions" size={20 * u} />
            <KineticText text={copy.subscriptions.title} size={64 * u} delay={6} />
            {stat}
          </div>
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};
