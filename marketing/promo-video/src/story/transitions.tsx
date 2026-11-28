/**
 * Custom high-energy transitions for @remotion/transitions:
 *  - whip:  exiting scene zooms + blurs away, entering one punches in from a blur (with direction)
 *  - zoomPunch: entering scene slams in from 1.25× with a flash
 *  - glitchCut: RGB-split stutter cut
 */
import type { TransitionPresentation, TransitionPresentationComponentProps } from "@remotion/transitions";
import React from "react";
import { AbsoluteFill, interpolate } from "remotion";

type WhipProps = { direction?: "left" | "right" | "up" | "down" };
const WhipComp: React.FC<TransitionPresentationComponentProps<WhipProps>> = ({ children, presentationDirection, presentationProgress: p, passedProps }) => {
  const dir = passedProps.direction ?? "left";
  const sign = dir === "left" || dir === "up" ? -1 : 1;
  const axis = dir === "left" || dir === "right" ? "X" : "Y";
  const exiting = presentationDirection === "exiting";
  const t = exiting ? p : 1 - p;
  const move = (exiting ? sign : -sign) * t * 35;
  const blur = Math.sin(Math.min(1, t) * Math.PI / 2) * 28;
  return (
    <AbsoluteFill style={{
      transform: `translate${axis}(${move}%) scale(${1 + t * 0.15})`, filter: `blur(${blur}px) brightness(${1 + t * 0.6})`,
      opacity: exiting ? interpolate(p, [0.6, 1], [1, 0], { extrapolateLeft: "clamp" }) : interpolate(p, [0, 0.35], [0, 1], { extrapolateRight: "clamp" }),
    }}>{children}</AbsoluteFill>
  );
};
export const whip = (props: WhipProps = {}): TransitionPresentation<WhipProps> => ({ component: WhipComp, props });

const ZoomPunchComp: React.FC<TransitionPresentationComponentProps<Record<string, never>>> = ({ children, presentationDirection, presentationProgress: p }) => {
  if (presentationDirection === "exiting") {
    return <AbsoluteFill style={{ transform: `scale(${1 + p * 0.4})`, filter: `blur(${p * 20}px)`, opacity: 1 - p }}>{children}</AbsoluteFill>;
  }
  return (
    <AbsoluteFill style={{ transform: `scale(${1.25 - 0.25 * p})`, filter: `blur(${(1 - p) * 16}px)`, opacity: Math.min(1, p * 2) }}>
      {children}
      <AbsoluteFill style={{ background: "#fff", opacity: (1 - p) * 0.5 }} />
    </AbsoluteFill>
  );
};
export const zoomPunch = (): TransitionPresentation<Record<string, never>> => ({ component: ZoomPunchComp, props: {} });

const GlitchCutComp: React.FC<TransitionPresentationComponentProps<Record<string, never>>> = ({ children, presentationDirection, presentationProgress: p }) => {
  const step = Math.floor(p * 6);
  const show = presentationDirection === "entering" ? step % 2 === 1 || p > 0.7 : step % 2 === 0 && p < 0.7;
  const jitter = (step % 3 - 1) * 24;
  return (
    <AbsoluteFill style={{ opacity: show ? 1 : 0, transform: `translateX(${p < 0.95 ? jitter : 0}px)`,
      filter: p < 0.9 ? "drop-shadow(-8px 0 0 rgba(255,0,90,.85)) drop-shadow(8px 0 0 rgba(0,220,255,.85))" : undefined }}>{children}</AbsoluteFill>
  );
};
export const glitchCut = (): TransitionPresentation<Record<string, never>> => ({ component: GlitchCutComp, props: {} });
