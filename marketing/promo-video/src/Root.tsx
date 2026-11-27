import React from "react";
import { Composition } from "remotion";
import { FPS, TOTAL_FRAMES } from "./timing";
import { GInfinityVideo } from "./Video";

export const RemotionRoot: React.FC = () => (
  <>
    {/* 16:9 for YouTube, LinkedIn, X, your website */}
    <Composition id="GInfinityPromo" component={GInfinityVideo} durationInFrames={TOTAL_FRAMES} fps={FPS} width={1920} height={1080} />
    {/* 9:16 for Instagram Reels, TikTok, YouTube Shorts, WhatsApp status */}
    <Composition id="GInfinityPromoVertical" component={GInfinityVideo} durationInFrames={TOTAL_FRAMES} fps={FPS} width={1080} height={1920} />
  </>
);
