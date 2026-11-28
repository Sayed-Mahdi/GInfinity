import { CameraMotionBlur } from "@remotion/motion-blur";
import { linearTiming, springTiming, TransitionSeries, type TransitionPresentation } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { pushCut } from "@remotion/transitions/push-cut";
import { slide } from "@remotion/transitions/slide";
import { wipe } from "@remotion/transitions/wipe";
import React from "react";
import { AbsoluteFill, Audio, getStaticFiles, interpolate, Sequence, staticFile, useVideoConfig } from "remotion";
import { Captions } from "../components/Captions";
import { config } from "../config";
import { Security } from "../scenes/Security";
import { Themes } from "../scenes/Themes";
import { Chaos, ColdOpen, Reveal } from "./scenes/Act1";
import { GAIStory, Montage, StoryOutro, WhyUs } from "./scenes/Act3";
import { BudgetsGoals, ConnectBank, ImportStatement, OverviewStory, SubscriptionsStory } from "./scenes/Features1";
import { Analytics, Investments, Receipts, Reimbursements, SplitBills, Vault } from "./scenes/Features2";
import { STORY_CUES } from "./sfx";
import { STORY_SCENES, STORY_TRANSITION } from "./timing";
import { VOICE_SEGMENTS } from "./voiceSegments";

const SCENE_COMPONENTS: Record<string, React.FC<{ durationInFrames: number }>> = {
  coldOpen: ColdOpen, chaos: Chaos, reveal: Reveal, overview: OverviewStory, connectBank: ConnectBank,
  importStatement: ImportStatement, budgetsGoals: BudgetsGoals, subscriptions: SubscriptionsStory, splitBills: SplitBills,
  receipts: Receipts, reimbursements: Reimbursements, vault: Vault, investments: Investments, analytics: Analytics,
  gai: GAIStory, themes: Themes, privacy: Security, whyUs: WhyUs, montage: Montage, outro: StoryOutro,
};

// Transition INTO each scene (index = scene index). Cuts are hard where drama needs it.
const smooth = () => springTiming({ config: { damping: 200 }, durationInFrames: STORY_TRANSITION });
const lin = () => linearTiming({ durationInFrames: STORY_TRANSITION });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const INTO: Record<string, () => { presentation: TransitionPresentation<any>; timing: ReturnType<typeof lin> }> = {
  chaos: () => ({ presentation: fade(), timing: lin() }),
  reveal: () => ({ presentation: fade(), timing: lin() }),
  overview: () => ({ presentation: pushCut(), timing: smooth() }),
  importStatement: () => ({ presentation: slide({ direction: "from-bottom" }), timing: smooth() }),
  budgetsGoals: () => ({ presentation: wipe({ direction: "from-left" }), timing: smooth() }),
  splitBills: () => ({ presentation: pushCut(), timing: smooth() }),
  receipts: () => ({ presentation: slide({ direction: "from-right" }), timing: smooth() }),
  gai: () => ({ presentation: fade(), timing: lin() }),
  themes: () => ({ presentation: wipe({ direction: "from-bottom" }), timing: smooth() }),
  whyUs: () => ({ presentation: pushCut(), timing: smooth() }),
  montage: () => ({ presentation: fade(), timing: lin() }),
  outro: () => ({ presentation: fade(), timing: lin() }),
};
const defaultInto = () => ({ presentation: slide({ direction: "from-right" }), timing: smooth() });

/** Only play audio files that exist in public/ (so the video renders before you generate audio). */
const has = (path: string | null) => !!path && getStaticFiles().some((f) => f.name === path);

export const StoryVideo: React.FC = () => {
  const { fps, durationInFrames } = useVideoConfig();
  const s = config.story;
  const voiceOn = has(s.voiceover);
  const musicVolume = (f: number) => {
    const sec = f / fps;
    const fadeInOut = interpolate(f, [0, 0.3 * fps, durationInFrames - 2 * fps, durationInFrames], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
    let duck = 1;
    if (voiceOn) for (const [a, b] of VOICE_SEGMENTS) {
      duck = Math.min(duck, interpolate(sec, [a - 0.3, a, b, b + 0.6], [1, config.duckTo, config.duckTo, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
    }
    return fadeInOut * duck * config.musicVolume;
  };

  const timeline = (
    <TransitionSeries>
      {STORY_SCENES.flatMap(([name, len], i) => {
        const Comp = SCENE_COMPONENTS[name];
        const seq = <TransitionSeries.Sequence key={name} durationInFrames={len}><Comp durationInFrames={len} /></TransitionSeries.Sequence>;
        if (i === 0) return [seq];
        const t = (INTO[name] ?? defaultInto)();
        return [<TransitionSeries.Transition key={`${name}-t`} presentation={t.presentation} timing={t.timing} />, seq];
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
      {has(s.captions) && <Captions file={s.captions!} />}
    </AbsoluteFill>
  );
};
