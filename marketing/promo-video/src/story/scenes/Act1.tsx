/** Act 1: the problem. Cold open → notification chaos → glitch → GInfinity reveal. */
import { noise2D } from "@remotion/noise";
import { AlertTriangle, Bell, CreditCard, FileSpreadsheet, FileText, MessageCircle, Receipt, Repeat, ShoppingBag, Wallet } from "lucide-react";
import React from "react";
import { AbsoluteFill, interpolate } from "remotion";
import { Background } from "../../components/Background";
import { KineticText } from "../../components/KineticText";
import { Logo } from "../../components/Logo";
import { useLayout } from "../../components/layout";
import { pop, progress } from "../../components/motion";
import { config } from "../../config";
import { colors, fonts } from "../../theme";
import { useF } from "../ui";

export const ColdOpen: React.FC = () => {
  const { f } = useF();
  const { u, vertical } = useLayout();
  const push = interpolate(f, [0, 150], [1, 1.08]);
  return (
    <AbsoluteFill>
      <Background hue="violet" grid={false} />
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", transform: `scale(${push})` }}>
        <KineticText text="Your money is *everywhere.*" size={(vertical ? 110 : 128) * u} delay={8} stagger={6} align="center" maxWidth={(vertical ? 900 : 1500) * u} />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const TOASTS: { icon: React.FC<{ size?: number; color?: string }>; title: string; body: string; tone: string }[] = [
  { icon: Repeat, title: "Netflix", body: "Renewed · $15.49", tone: colors.negative },
  { icon: MessageCircle, title: "Sam", body: "who paid for dinner??", tone: colors.accent },
  { icon: AlertTriangle, title: "Bank", body: "Low balance warning", tone: "#f5b544" },
  { icon: Receipt, title: "Receipt", body: "Can't find the TV warranty", tone: colors.muted },
  { icon: FileSpreadsheet, title: "budget_2026.xlsx", body: "Formula error in C14", tone: colors.positive },
  { icon: Repeat, title: "Spotify", body: "Renewed · $10.99", tone: colors.negative },
  { icon: CreditCard, title: "Card", body: "Payment due in 3 days", tone: "#f5b544" },
  { icon: ShoppingBag, title: "Amazon", body: "Order placed · $64.20", tone: colors.accent },
  { icon: Wallet, title: "Work", body: "Expense claim still pending", tone: "#b6a9ff" },
  { icon: FileText, title: "Statement", body: "November PDF is ready", tone: colors.muted },
  { icon: Repeat, title: "Gym", body: "Membership renewed · $39.99", tone: colors.negative },
  { icon: MessageCircle, title: "Priya", body: "can you send me $40?", tone: colors.accent },
  { icon: Bell, title: "Budget", body: "You overspent on Dining", tone: colors.negative },
  { icon: Repeat, title: "iCloud+", body: "Renewed · $2.99", tone: colors.negative },
];
/** Frames (scene-relative) when each notification lands; also used for the "ding" sounds. */
export const CHAOS_TOAST_FRAMES = TOASTS.map((_, i) => 12 + Math.round(i * 11 - i * i * 0.18));
export const CHAOS_GLITCH_FRAME = 196;

export const Chaos: React.FC = () => {
  const { f, fps } = useF();
  const { u, vertical, width, height } = useLayout();
  const stress = progress(f, 20, CHAOS_GLITCH_FRAME);
  const shake = stress * 14 * u;
  const sx = noise2D("x", f / 6, 0) * shake, sy = noise2D("y", 0, f / 6) * shake;
  const glitch = f >= CHAOS_GLITCH_FRAME && f < CHAOS_GLITCH_FRAME + 18;
  const black = interpolate(f, [CHAOS_GLITCH_FRAME + 14, CHAOS_GLITCH_FRAME + 22], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const cols = vertical ? 2 : 4;

  const layer = (offset = 0, tint?: string) => (
    <AbsoluteFill style={{ transform: `translate(${sx + offset}px, ${sy}px)`, mixBlendMode: tint ? "screen" : undefined, opacity: tint ? 0.7 : 1 }}>
      {TOASTS.map((t, i) => {
        const s = pop(f, fps, CHAOS_TOAST_FRAMES[i], 12);
        const col = i % cols, row = Math.floor(i / cols);
        const jitterX = noise2D("tx", i, 0) * 120 * u, jitterY = noise2D("ty", 0, i) * 70 * u;
        const x = ((col + 0.5) / cols) * width - 230 * u + jitterX;
        const y = (vertical ? 260 : 90) * u + row * (vertical ? 190 : 230) * u + jitterY;
        const Icon = t.icon;
        return (
          <div key={i} style={{
            position: "absolute", left: x, top: y, width: 460 * u, display: "flex", gap: 18 * u, alignItems: "center",
            padding: `${18 * u}px ${22 * u}px`, borderRadius: 22 * u, background: tint ? tint : "rgba(22,32,48,.92)",
            border: "1px solid rgba(160,180,230,.25)", boxShadow: `0 ${20 * u}px ${50 * u}px rgba(0,0,0,.5)`,
            fontFamily: fonts.sans, color: colors.text, opacity: s,
            transform: `scale(${0.7 + 0.3 * s}) rotate(${noise2D("r", i, 1) * 6}deg)`,
          }}>
            <span style={{ width: 52 * u, height: 52 * u, borderRadius: 14 * u, display: "grid", placeItems: "center", background: `${t.tone}22`, flexShrink: 0 }}>
              <Icon size={28 * u} color={t.tone} />
            </span>
            <div>
              <div style={{ fontSize: 22 * u, fontWeight: 700 }}>{t.title}</div>
              <div style={{ fontSize: 20 * u, color: colors.muted }}>{t.body}</div>
            </div>
          </div>
        );
      })}
    </AbsoluteFill>
  );

  return (
    <AbsoluteFill style={{ background: colors.bg }}>
      <Background hue="violet" grid={false} />
      {/* red pressure vignette */}
      <AbsoluteFill style={{ background: `radial-gradient(ellipse at center, transparent 40%, rgba(255,60,90,${0.28 * stress}) 100%)` }} />
      {layer()}
      {glitch && layer(-18 * u, "rgba(255,0,80,.25)")}
      {glitch && layer(18 * u, "rgba(0,200,255,.25)")}
      {glitch && <AbsoluteFill style={{ background: `repeating-linear-gradient(0deg, rgba(255,255,255,.07) 0 ${2 * u}px, transparent ${2 * u}px ${6 * u}px)` }} />}
      <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: (vertical ? 300 : 90) * u }}>
        <div style={{ fontFamily: fonts.sans, fontWeight: 800, fontSize: (vertical ? 54 : 58) * u, color: colors.text, opacity: progress(f, 120, 140),
          textShadow: "0 6px 30px rgba(0,0,0,.8)", textAlign: "center", padding: `0 ${40 * u}px` }}>
          Too many apps. Too little clarity.
        </div>
      </AbsoluteFill>
      <AbsoluteFill style={{ background: "#000", opacity: black }} />
    </AbsoluteFill>
  );
};

export const Reveal: React.FC = () => {
  const { f } = useF();
  const { u, vertical } = useLayout();
  const burst = progress(f, 4, 50);
  const from = interpolate(f, [0, 20], [1, 0], { extrapolateRight: "clamp" });
  return (
    <AbsoluteFill>
      <Background grid />
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
        {[0, 1].map((i) => (
          <div key={i} style={{ position: "absolute", width: (700 + i * 500) * u * burst, height: (700 + i * 500) * u * burst, borderRadius: "50%",
            border: `${2 * u}px solid rgba(61,151,255,${0.7 - i * 0.3})`, opacity: 1 - burst, boxShadow: `0 0 ${90 * u}px rgba(61,151,255,.4)` }} />
        ))}
      </AbsoluteFill>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 44 * u }}>
        <Logo size={(vertical ? 160 : 190) * u} delay={6} />
        <KineticText text={config.tagline} size={(vertical ? 54 : 62) * u} delay={48} align="center" serif={false} weight={500} color="#c9d6ea" maxWidth={(vertical ? 900 : 1400) * u} />
      </AbsoluteFill>
      <AbsoluteFill style={{ background: "#000", opacity: from }} />
    </AbsoluteFill>
  );
};
