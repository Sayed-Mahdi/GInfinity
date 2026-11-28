/**
 * Clean, eye-friendly transitions for @remotion/transitions (no flashes, no blur, no brightness spikes):
 *  - whip:      a smooth push in a direction (both scenes move together, slight depth)
 *  - zoomPunch: the new scene settles in from a gentle 1.06x zoom while the old one recedes
 *  - glitchCut: a quick, plain crossfade (kept under the old name so the timeline doesn't change)
 */
import type { TransitionPresentation, TransitionPresentationComponentProps } from "@remotion/transitions";
import React from "react";
import { AbsoluteFill, Easing, interpolate } from "remotion";

const smooth = Easing.bezier(0.45, 0, 0.15, 1);

type WhipProps = { direction?: "left" | "right" | "up" | "down" };
const WhipComp: React.FC<TransitionPresentationComponentProps<WhipProps>> = ({ children, presentationDirection, presentationProgress, passedProps }) => {
  const p = smooth(presentationProgress);
  const dir = passedProps.direction ?? "left";
  const axis = dir === "left" || dir === "right" ? "X" : "Y";
  const sign = dir === "left" || dir === "up" ? -1 : 1;
  const exiting = presentationDirection === "exiting";
  const offset = exiting ? sign * p * 100 : -sign * (1 - p) * 100;
  const scale = exiting ? 1 - p * 0.04 : 0.96 + p * 0.04;
  return <AbsoluteFill style={{ transform: `translate${axis}(${offset}%) scale(${scale})` }}>{children}</AbsoluteFill>;
};
export const whip = (props: WhipProps = {}): TransitionPresentation<WhipProps> => ({ component: WhipComp, props });

const ZoomPunchComp: React.FC<TransitionPresentationComponentProps<Record<string, never>>> = ({ children, presentationDirection, presentationProgress }) => {
  const p = smooth(presentationProgress);
  if (presentationDirection === "exiting") {
    return <AbsoluteFill style={{ transform: `scale(${1 - p * 0.04})`, opacity: 1 - p }}>{children}</AbsoluteFill>;
  }
  return <AbsoluteFill style={{ transform: `scale(${1.06 - 0.06 * p})`, opacity: interpolate(p, [0, 0.6], [0, 1], { extrapolateRight: "clamp" }) }}>{children}</AbsoluteFill>;
};
export const zoomPunch = (): TransitionPresentation<Record<string, never>> => ({ component: ZoomPunchComp, props: {} });

const FadeCutComp: React.FC<TransitionPresentationComponentProps<Record<string, never>>> = ({ children, presentationDirection, presentationProgress }) => (
  <AbsoluteFill style={{ opacity: presentationDirection === "entering" ? smooth(presentationProgress) : 1 }}>{children}</AbsoluteFill>
);
export const glitchCut = (): TransitionPresentation<Record<string, never>> => ({ component: FadeCutComp, props: {} });
