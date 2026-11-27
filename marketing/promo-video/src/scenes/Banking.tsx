import { ArrowLeftRight, Clock, RefreshCw, Undo2 } from "lucide-react";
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

/** Accounts window slides back, Transactions window slides forward; feature pills cascade in. */
export const Banking: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { u, vertical, width } = useLayout();
  const back = glide(frame, fps, 4, 40);
  const front = glide(frame, fps, 22, 40);
  const w = (vertical ? 900 : 1150) * u;
  const icons = [<RefreshCw size={22 * u} />, <Undo2 size={22 * u} />, <ArrowLeftRight size={22 * u} />, <Clock size={22 * u} />];
  const tones = [colors.accent, colors.positive, "#8b78ff", "#f5a524"];
  const drift = interpolate(frame, [0, 210], [0, -30 * u]);

  return (
    <AbsoluteFill>
      <Background hue="teal" />
      <AbsoluteFill style={{ alignItems: vertical ? "center" : "flex-start", padding: vertical ? `${170 * u}px ${60 * u}px` : `${80 * u}px ${100 * u}px`, gap: 26 * u }}>
        <Eyebrow text="Bank sync" size={(vertical ? 26 : 20) * u} />
        <KineticText text={copy.banking.title} size={(vertical ? 88 : 72) * u} delay={6} align={vertical ? "center" : "left"} maxWidth={(vertical ? 940 : 900) * u} />
      </AbsoluteFill>

      {/* two stacked windows */}
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
        <div style={{ position: "relative", width: vertical ? width : 1700 * u, height: vertical ? 1000 * u : 700 * u, marginTop: vertical ? 140 * u : 260 * u }}>
          <div style={{
            position: "absolute", left: vertical ? 40 * u : 470 * u, top: vertical ? 0 : -30 * u, opacity: back * 0.85,
            transform: `translateX(${interpolate(back, [0, 1], [-200 * u, 0]) + drift}px) scale(${interpolate(back, [0, 1], [0.78, 0.74])})`, transformOrigin: "top left",
            filter: "brightness(.75)",
          }}>
            <BrowserFrame width={w} path="/accounts"><Shot src="accounts.jpg" from={{ scale: 1, x: 0, y: 0 }} to={{ scale: 1.05, x: 0, y: 0 }} /></BrowserFrame>
          </div>
          <div style={{
            position: "absolute", left: vertical ? 140 * u : 700 * u, top: vertical ? 300 * u : 100 * u, opacity: front,
            transform: `translateX(${interpolate(front, [0, 1], [260 * u, 0]) - drift}px) scale(.8)`, transformOrigin: "top left",
          }}>
            <BrowserFrame width={w} path="/transactions">
              <Shot src="transactions.jpg" from={{ scale: 1.05, x: 0, y: 0 }} to={{ scale: 1.35, x: -6, y: -14 }} start={40} end={205} />
            </BrowserFrame>
          </div>
        </div>
      </AbsoluteFill>

      <AbsoluteFill style={{
        justifyContent: "flex-end", alignItems: vertical ? "center" : "flex-start",
        padding: vertical ? `0 0 ${150 * u}px` : `0 0 ${90 * u}px ${100 * u}px`,
      }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 16 * u, alignItems: vertical ? "center" : "flex-start" }}>
          {copy.banking.pills.map((p, i) => (
            <Callout key={p} text={p} icon={icons[i]} tone={tones[i]} delay={55 + i * 16} size={(vertical ? 30 : 25) * u} from="left" />
          ))}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
