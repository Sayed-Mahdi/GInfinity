import { Banknote, CreditCard, FileSpreadsheet, FileText, LineChart, PiggyBank, Receipt, Repeat, Users } from "lucide-react";
import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { Background } from "../components/Background";
import { KineticText } from "../components/KineticText";
import { InfinityMark } from "../components/Logo";
import { useLayout } from "../components/layout";
import { ease, pop } from "../components/motion";
import { copy } from "../config";
import { colors, fonts } from "../theme";

const ICONS = [CreditCard, FileSpreadsheet, Receipt, Repeat, Users, LineChart, PiggyBank, FileText, Banknote];

/** Scattered "places your money lives" collapse into the StalkMoney mark. */
export const Problem: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { u, vertical, width, height } = useLayout();
  const collapse = interpolate(frame, [70, 100], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });
  const chips = copy.problem.chips;
  const markIn = pop(frame, fps, 92, 12);

  return (
    <AbsoluteFill>
      <Background hue="violet" grid={false} />
      {chips.map((label, i) => {
        // vertical: rotate the ring so no chip sits beside the headline
        const angle = (i / chips.length) * Math.PI * 2 - Math.PI / 2 + (vertical ? Math.PI / chips.length : 0);
        const rx = 0.36 * width, ry = (vertical ? 0.3 : 0.32) * height;
        const bob = Math.sin(frame / 14 + i) * 10 * u;
        const x = Math.cos(angle) * rx * (1 - collapse);
        const y = Math.sin(angle) * ry * (1 - collapse) + bob * (1 - collapse);
        const s = pop(frame, fps, 4 + i * 4, 12);
        const Icon = ICONS[i % ICONS.length];
        return (
          <AbsoluteFill key={label} style={{ alignItems: "center", justifyContent: "center" }}>
            <div style={{
              transform: `translate(${x}px, ${y}px) scale(${s * (1 - collapse * 0.7)}) rotate(${(i % 2 ? 1 : -1) * 4 * (1 - collapse)}deg)`,
              opacity: s * (1 - collapse), display: "flex", alignItems: "center", gap: 14 * u, padding: `${16 * u}px ${24 * u}px`,
              borderRadius: 18 * u, background: "rgba(23,36,57,.8)", border: "1px solid rgba(150,170,230,.25)",
              boxShadow: `0 ${18 * u}px ${40 * u}px rgba(0,0,0,.45)`, fontFamily: fonts.sans, fontSize: 30 * u, fontWeight: 600, color: colors.text,
            }}>
              <Icon size={34 * u} color={colors.accent} strokeWidth={2} /> {label}
            </div>
          </AbsoluteFill>
        );
      })}
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", opacity: 1 - collapse }}>
        <KineticText text={copy.problem.line1} size={(vertical ? 74 : 84) * u} delay={20} align="center" maxWidth={(vertical ? 860 : 1300) * u} />
      </AbsoluteFill>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 40 * u, opacity: markIn }}>
        <div style={{ transform: `scale(${interpolate(markIn, [0, 1], [0.4, 1])})` }}><InfinityMark size={190 * u} delay={92} drawFrames={30} /></div>
        <KineticText text={copy.problem.line2} size={(vertical ? 74 : 84) * u} delay={100} align="center" maxWidth={(vertical ? 860 : 1300) * u} />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
