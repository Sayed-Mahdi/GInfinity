import { Sparkles } from "lucide-react";
import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { Background } from "../components/Background";
import { Shot } from "../components/Frames";
import { Eyebrow, KineticText } from "../components/KineticText";
import { InfinityMark } from "../components/Logo";
import { useLayout } from "../components/layout";
import { glide, pop } from "../components/motion";
import { copy } from "../config";
import { accentGradient, colors, fonts } from "../theme";

/** A chat with G: the question types itself, G "thinks", then answers word by word. */
export const GAI: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { u, vertical } = useLayout();
  const card = glide(frame, fps, 4, 35);
  const q = copy.gai.question;
  const typed = q.slice(0, Math.floor(interpolate(frame, [22, 70], [0, q.length], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })));
  const thinking = frame > 74 && frame < 96;
  const answerWords = copy.gai.answer.split(" ");
  const shown = Math.floor(interpolate(frame, [96, 150], [0, answerWords.length], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
  const answerIn = pop(frame, fps, 94, 14);
  const cardW = (vertical ? 940 : 1100) * u;
  const fs = (vertical ? 36 : 32) * u;

  return (
    <AbsoluteFill>
      <Background hue="violet" grid={false} />
      {/* the app, blurred, behind the chat */}
      <AbsoluteFill style={{ opacity: 0.35, filter: `blur(${10 * u}px)`, transform: "scale(1.1)" }}>
        <Shot src="analytics.jpg" from={{ scale: 1, x: 0, y: 0 }} to={{ scale: 1.06, x: -2, y: 0 }} />
      </AbsoluteFill>
      <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(7,11,18,.55), rgba(7,11,18,.85))" }} />

      <AbsoluteFill style={{ alignItems: "center", paddingTop: (vertical ? 200 : 80) * u, gap: 22 * u }}>
        <Eyebrow text="G AI assistant" size={(vertical ? 26 : 20) * u} />
        <KineticText text={copy.gai.title} size={(vertical ? 92 : 76) * u} align="center" delay={4} />
      </AbsoluteFill>

      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingTop: (vertical ? 120 : 190) * u }}>
        <div style={{
          width: cardW, padding: 40 * u, borderRadius: 34 * u, background: "rgba(14,22,34,.82)", border: "1px solid rgba(140,180,240,.22)",
          boxShadow: `0 ${40 * u}px ${100 * u}px rgba(0,0,0,.55), 0 0 ${80 * u}px rgba(61,151,255,.15)`, backdropFilter: "blur(20px)",
          opacity: card, transform: `translateY(${interpolate(card, [0, 1], [80 * u, 0])}px) scale(${interpolate(card, [0, 1], [0.94, 1])})`,
          display: "flex", flexDirection: "column", gap: 28 * u, fontFamily: fonts.sans,
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16 * u, color: colors.muted, fontSize: 24 * u, fontWeight: 600 }}>
            <InfinityMark size={56 * u} drawFrames={1} /> G · your money assistant
          </div>
          {/* user bubble */}
          <div style={{ alignSelf: "flex-end", maxWidth: "82%", padding: `${22 * u}px ${28 * u}px`, borderRadius: `${28 * u}px ${28 * u}px ${8 * u}px ${28 * u}px`,
            background: colors.accentDeep, color: "#fff", fontSize: fs, lineHeight: 1.35, minHeight: fs * 1.35 }}>
            {typed}<span style={{ opacity: frame < 72 && Math.floor(frame / 8) % 2 === 0 ? 1 : 0 }}>|</span>
          </div>
          {/* G's answer */}
          <div style={{ display: "flex", gap: 18 * u, alignItems: "flex-start", opacity: frame > 74 ? 1 : 0 }}>
            <div style={{ width: 58 * u, height: 58 * u, borderRadius: "50%", flexShrink: 0, display: "grid", placeItems: "center", background: accentGradient }}>
              <Sparkles size={28 * u} color="#06101f" />
            </div>
            <div style={{
              padding: `${22 * u}px ${28 * u}px`, borderRadius: `${8 * u}px ${28 * u}px ${28 * u}px ${28 * u}px`, background: colors.surfaceSoft,
              border: `1px solid ${colors.border}`, color: colors.text, fontSize: fs, lineHeight: 1.4, minWidth: 140 * u,
              transform: `scale(${thinking ? 1 : interpolate(answerIn, [0, 1], [0.96, 1])})`, transformOrigin: "top left",
            }}>
              {thinking ? (
                <span style={{ display: "inline-flex", gap: 10 * u }}>
                  {[0, 1, 2].map((i) => <span key={i} style={{ width: 14 * u, height: 14 * u, borderRadius: "50%", background: colors.muted, opacity: 0.35 + 0.65 * Math.max(0, Math.sin((frame - i * 4) / 4)) }} />)}
                </span>
              ) : (
                answerWords.slice(0, shown).map((w, i) => (
                  <span key={i} style={{ opacity: Math.min(1, (shown - i) / 2), color: /\$|62%/.test(w) ? colors.positive : undefined, fontWeight: /\$|62%/.test(w) ? 700 : 400 }}>{w} </span>
                ))
              )}
            </div>
          </div>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
