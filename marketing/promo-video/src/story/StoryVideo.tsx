import { CameraMotionBlur } from "@remotion/motion-blur";
import { linearTiming, TransitionSeries, type TransitionPresentation } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import React from "react";
import { AbsoluteFill, Audio, getStaticFiles, interpolate, Sequence, staticFile, useVideoConfig } from "remotion";
import { Captions } from "../components/Captions";
import { config } from "../config";
import { BankSync, BudgetsGoals, ImportStatement, OverviewCh } from "./scenes/Chapters1";
import { ReceiptsVault, SplitBills, Subscriptions } from "./scenes/Chapters2";
import { CTA, Everywhere, GAI, Montage, Privacy, Proof, TrackEverything } from "./scenes/Chapters3";
import { Hook, Problem, Turn } from "./scenes/Opening";
import { STORY_CUES } from "./sfx";
import { STORY_SCENES, STORY_TRANSITION } from "./timing";
import { glitchCut, whip, zoomPunch } from "./transitions";
import { VOICE_SEGMENTS } from "./voiceSegments";

const SCENE_COMPONENTS: Record<string, React.FC<{ durationInFrames: number }>> = {
  hook: Hook, problem: Problem, turn: Turn, overview: OverviewCh, bankSync: BankSync, importStatement: ImportStatement,
  budgetsGoals: BudgetsGoals, subscriptions: Subscriptions, splitBills: SplitBills, receiptsVault: ReceiptsVault,
  trackEverything: TrackEverything, gai: GAI, everywhere: Everywhere, privacy: Privacy, proof: Proof, montage: Montage, cta: CTA,
};

// How each scene comes in. Drops get a zoom-punch, chapters whip, the problem glitches.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const INTO: Record<string, () => TransitionPresentation<any>> = {
  problem: glitchCut, turn: glitchCut, overview: zoomPunch,
  bankSync: () => whip({ direction: "left" }), importStatement: () => whip({ direction: "up" }), budgetsGoals: () => whip({ direction: "left" }),
  subscriptions: zoomPunch, splitBills: () => whip({ direction: "right" }), receiptsVault: () => whip({ direction: "left" }),
  trackEverything: () => whip({ direction: "up" }), gai: () => fade(), everywhere: zoomPunch, privacy: () => whip({ direction: "left" }),
  proof: zoomPunch, montage: glitchCut, cta: zoomPunch,
};

/** Only play audio files that exist in public/ (so the video renders before you generate audio). */
const has = (path: string | null) => !!path && getStaticFiles().some((f) => f.name === path);

export const StoryVideo: React.FC = () => {
  const { fps, durationInFrames } = useVideoConfig();
  const s = config.story;
  const voiceOn = has(s.voiceover);
  const musicVolume = (f: number) => {
    const sec = f / fps;
    const fadeInOut = interpolate(f, [0, 3, durationInFrames - 1.5 * fps, durationInFrames], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
    let duck = 1;
    if (voiceOn) for (const [a, b] of VOICE_SEGMENTS) {
      duck = Math.min(duck, interpolate(sec, [a - 0.25, a, b, b + 0.4], [1, config.duckTo, config.duckTo, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
    }
    return fadeInOut * duck * s.musicVolume;
  };

  const timeline = (
    <TransitionSeries>
      {STORY_SCENES.flatMap(([name, len], i) => {
        const Comp = SCENE_COMPONENTS[name];
        const seq = <TransitionSeries.Sequence key={name} durationInFrames={len}><Comp durationInFrames={len} /></TransitionSeries.Sequence>;
        if (i === 0) return [seq];
        const presentation = (INTO[name] ?? (() => whip()))();
        return [<TransitionSeries.Transition key={`${name}-t`} presentation={presentation} timing={linearTiming({ durationInFrames: STORY_TRANSITION })} />, seq];
      })}
    </TransitionSeries>
  );

  return (
    <AbsoluteFill style={{ background: "#05080d" }}>
      {s.motionBlur ? <CameraMotionBlur shutterAngle={180} samples={6}>{timeline}</CameraMotionBlur> : timeline}
      {has(s.music) && <Audio src={staticFile(s.music!)} volume={musicVolume} />}
      {voiceOn && <Audio src={staticFile(s.voiceover!)} volume={config.voiceVolume} />}
      {config.soundEffects && STORY_CUES.filter((c) => has(`audio/sfx/${c.sound}.mp3`)).map((c, i) => (
        <Sequence key={i} from={Math.max(0, c.frame)} layout="none">
          <Audio src={staticFile(`audio/sfx/${c.sound}.mp3`)} volume={c.volume * config.sfxVolume} />
        </Sequence>
      ))}
      {s.captionsOn && has(s.captions) && <Captions file={s.captions!} />}
    </AbsoluteFill>
  );
};
