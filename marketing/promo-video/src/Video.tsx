import { linearTiming, springTiming, TransitionSeries } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { pushCut } from "@remotion/transitions/push-cut";
import { slide } from "@remotion/transitions/slide";
import { wipe } from "@remotion/transitions/wipe";
import React from "react";
import { AbsoluteFill, Audio, Sequence, interpolate, staticFile, useVideoConfig } from "remotion";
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
import { CUES } from "./sfx";
import { SCENES, TRANSITION } from "./timing";
import { VOICE_SEGMENTS } from "./voiceSegments";

const smooth = () => springTiming({ config: { damping: 200 }, durationInFrames: TRANSITION });
const lin = () => linearTiming({ durationInFrames: TRANSITION });

export const StalkMoneyVideo: React.FC = () => {
  const { durationInFrames, fps } = useVideoConfig();
  // Music fades in and out, and dips smoothly under the voice ("ducking"), coming back up between lines.
  const musicVolume = (f: number) => {
    const sec = f / fps;
    const fadeInOut = interpolate(f, [0, 0.5 * fps, durationInFrames - 1.5 * fps, durationInFrames], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
    let duck = 1;
    if (config.voiceover) {
      for (const [a, b] of VOICE_SEGMENTS) {
        // ramp down 0.3 s before the line, back up over 0.6 s after it
        const d = interpolate(sec, [a - 0.3, a, b, b + 0.6], [1, config.duckTo, config.duckTo, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
        duck = Math.min(duck, d);
      }
    }
    return fadeInOut * duck * config.musicVolume;
  };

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
      {config.voiceover && <Audio src={staticFile(config.voiceover)} volume={config.voiceVolume} />}
      {config.soundEffects && CUES.map((c, i) => (
        <Sequence key={i} from={Math.max(0, c.frame)} layout="none">
          <Audio src={staticFile(`audio/sfx/${c.sound}.mp3`)} volume={c.volume * config.sfxVolume} />
        </Sequence>
      ))}
      {config.captions && <Captions file={config.captions} />}
    </AbsoluteFill>
  );
};
