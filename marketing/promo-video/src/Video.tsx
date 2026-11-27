import { linearTiming, springTiming, TransitionSeries } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { pushCut } from "@remotion/transitions/push-cut";
import { slide } from "@remotion/transitions/slide";
import { wipe } from "@remotion/transitions/wipe";
import React from "react";
import { AbsoluteFill, Audio, interpolate, staticFile, useVideoConfig } from "remotion";
import { Captions } from "./components/Captions";
import { config } from "./config";
import { Banking } from "./scenes/Banking";
import { GAI } from "./scenes/GAI";
import { GSuite } from "./scenes/GSuite";
import { Intro } from "./scenes/Intro";
import { Outro } from "./scenes/Outro";
import { Overview } from "./scenes/Overview";
import { Phone } from "./scenes/Phone";
import { Planning } from "./scenes/Planning";
import { Problem } from "./scenes/Problem";
import { Security } from "./scenes/Security";
import { Subscriptions } from "./scenes/Subscriptions";
import { Themes } from "./scenes/Themes";
import { SCENES, TRANSITION } from "./timing";

const smooth = () => springTiming({ config: { damping: 200 }, durationInFrames: TRANSITION });
const lin = () => linearTiming({ durationInFrames: TRANSITION });

export const GInfinityVideo: React.FC = () => {
  const { durationInFrames, fps } = useVideoConfig();
  // music fades in/out, and sits lower when there's a voiceover
  const musicVolume = (f: number) =>
    interpolate(f, [0, fps, durationInFrames - 2 * fps, durationInFrames], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })
    * config.musicVolume * (config.voiceover ? 0.35 : 1);

  return (
    <AbsoluteFill style={{ background: "#05080d" }}>
      <TransitionSeries>
        <TransitionSeries.Sequence durationInFrames={SCENES.intro}><Intro /></TransitionSeries.Sequence>
        <TransitionSeries.Transition presentation={fade()} timing={lin()} />
        <TransitionSeries.Sequence durationInFrames={SCENES.problem}><Problem /></TransitionSeries.Sequence>
        <TransitionSeries.Transition presentation={pushCut()} timing={smooth()} />
        <TransitionSeries.Sequence durationInFrames={SCENES.overview}><Overview /></TransitionSeries.Sequence>
        <TransitionSeries.Transition presentation={slide({ direction: "from-right" })} timing={smooth()} />
        <TransitionSeries.Sequence durationInFrames={SCENES.banking}><Banking /></TransitionSeries.Sequence>
        <TransitionSeries.Transition presentation={wipe({ direction: "from-left" })} timing={smooth()} />
        <TransitionSeries.Sequence durationInFrames={SCENES.planning}><Planning /></TransitionSeries.Sequence>
        <TransitionSeries.Transition presentation={slide({ direction: "from-bottom" })} timing={smooth()} />
        <TransitionSeries.Sequence durationInFrames={SCENES.subscriptions}><Subscriptions /></TransitionSeries.Sequence>
        <TransitionSeries.Transition presentation={pushCut()} timing={smooth()} />
        <TransitionSeries.Sequence durationInFrames={SCENES.gsuite}><GSuite /></TransitionSeries.Sequence>
        <TransitionSeries.Transition presentation={fade()} timing={lin()} />
        <TransitionSeries.Sequence durationInFrames={SCENES.gai}><GAI /></TransitionSeries.Sequence>
        <TransitionSeries.Transition presentation={slide({ direction: "from-right" })} timing={smooth()} />
        <TransitionSeries.Sequence durationInFrames={SCENES.themes}><Themes /></TransitionSeries.Sequence>
        <TransitionSeries.Transition presentation={wipe({ direction: "from-bottom" })} timing={smooth()} />
        <TransitionSeries.Sequence durationInFrames={SCENES.phone}><Phone /></TransitionSeries.Sequence>
        <TransitionSeries.Transition presentation={fade()} timing={lin()} />
        <TransitionSeries.Sequence durationInFrames={SCENES.security}><Security /></TransitionSeries.Sequence>
        <TransitionSeries.Transition presentation={fade()} timing={lin()} />
        <TransitionSeries.Sequence durationInFrames={SCENES.outro}><Outro /></TransitionSeries.Sequence>
      </TransitionSeries>

      {config.music && <Audio src={staticFile(config.music)} volume={musicVolume} />}
      {config.voiceover && <Audio src={staticFile(config.voiceover)} />}
      {config.captions && <Captions file={config.captions} />}
    </AbsoluteFill>
  );
};
