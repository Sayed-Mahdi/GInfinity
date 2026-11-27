import { createTikTokStyleCaptions, type Caption } from "@remotion/captions";
import React, { useEffect, useMemo, useState } from "react";
import { AbsoluteFill, Sequence, cancelRender, continueRender, delayRender, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { colors, fonts } from "../theme";
import { useLayout } from "./layout";

/**
 * Word-highlighted captions from public/<file> (Remotion Caption[] JSON).
 * Make that file from your voiceover with tools/whisperx_to_captions.py.
 */
export const Captions: React.FC<{ file: string }> = ({ file }) => {
  const [captions, setCaptions] = useState<Caption[] | null>(null);
  const [handle] = useState(() => delayRender("Loading captions"));
  const { fps } = useVideoConfig();

  useEffect(() => {
    fetch(staticFile(file))
      .then((r) => r.json())
      .then((data: Caption[]) => { setCaptions(data); continueRender(handle); })
      .catch((e) => cancelRender(e));
  }, [file, handle]);

  const pages = useMemo(
    () => (captions ? createTikTokStyleCaptions({ captions, combineTokensWithinMilliseconds: 900 }).pages : []),
    [captions],
  );

  return (
    <AbsoluteFill>
      {pages.map((page, i) => {
        const from = Math.round((page.startMs / 1000) * fps);
        const next = pages[i + 1];
        const end = next ? Math.round((next.startMs / 1000) * fps) : from + Math.round((page.durationMs / 1000) * fps);
        if (end <= from) return null;
        return (
          <Sequence key={i} from={from} durationInFrames={end - from} layout="none">
            <CaptionPage page={page} />
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};

const CaptionPage: React.FC<{ page: ReturnType<typeof createTikTokStyleCaptions>["pages"][number] }> = ({ page }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { u, vertical } = useLayout();
  const nowMs = page.startMs + (frame / fps) * 1000;
  return (
    <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: (vertical ? 190 : 54) * u }}>
      <div style={{
        maxWidth: (vertical ? 900 : 1500) * u, textAlign: "center", padding: `${12 * u}px ${26 * u}px`, borderRadius: 18 * u,
        background: "rgba(5,9,15,.72)", fontFamily: fonts.sans, fontWeight: 700, fontSize: (vertical ? 50 : 40) * u, lineHeight: 1.25,
        color: "rgba(244,247,255,.55)", whiteSpace: "pre-wrap",
      }}>
        {page.tokens.map((t, i) => (
          <span key={i} style={{ color: nowMs >= t.fromMs ? (nowMs < t.toMs ? colors.accent : colors.text) : undefined }}>{t.text}</span>
        ))}
      </div>
    </AbsoluteFill>
  );
};
