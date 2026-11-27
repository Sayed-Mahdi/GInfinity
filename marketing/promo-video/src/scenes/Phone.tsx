import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { Background } from "../components/Background";
import { PhoneFrame } from "../components/Frames";
import { Eyebrow, KineticText } from "../components/KineticText";
import { useLayout } from "../components/layout";
import { glide } from "../components/motion";
import { copy } from "../config";

const PHONES = ["phone-transactions.jpg", "phone-overview.jpg", "phone-subscriptions.jpg"];

/** Three phones rise in, the middle one highest; screens scroll gently. */
export const Phone: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { u, vertical } = useLayout();
  const h = (vertical ? 900 : 720) * u;

  return (
    <AbsoluteFill>
      <Background hue="teal" />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: (vertical ? 200 : 70) * u, gap: 20 * u }}>
        <Eyebrow text="Mobile" size={(vertical ? 26 : 20) * u} />
        <KineticText text={copy.phone.title} size={(vertical ? 86 : 72) * u} align="center" maxWidth={(vertical ? 940 : 1500) * u} delay={4} />
      </AbsoluteFill>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingTop: (vertical ? 380 : 260) * u }}>
        {PHONES.map((src, i) => {
          const k = i - 1;
          const g = glide(frame, fps, 10 + Math.abs(k) * 10, 40);
          const scroll = interpolate(frame, [40, 120], [0, 14], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
          return (
            <div key={src} style={{
              position: "absolute", zIndex: k === 0 ? 3 : 1, opacity: g,
              transform: `translate(${k * (vertical ? 330 : 380) * u}px, ${interpolate(g, [0, 1], [500 * u, Math.abs(k) * 60 * u])}px) rotate(${k * 6}deg) scale(${k === 0 ? 1 : 0.88})`,
            }}>
              <PhoneFrame height={h} src={src} scroll={k === 0 ? scroll : scroll * 0.5} />
            </div>
          );
        })}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
