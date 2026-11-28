import React from "react";
import { Composition } from "remotion";
import { StoryVideo } from "./story/StoryVideo";
import { STORY_FPS, STORY_TOTAL } from "./story/timing";
import { FPS, TOTAL_FRAMES } from "./timing";
import { GInfinityVideo } from "./Video";

export const RemotionRoot: React.FC = () => (
  <>
    {/* Listed first so the studio opens it by default. The 2-minute story: problem → every feature in action → why GInfinity → call to action */}
    <Composition id="GInfinityStory" component={StoryVideo} durationInFrames={STORY_TOTAL} fps={STORY_FPS} width={1920} height={1080} />
    <Composition id="GInfinityStoryVertical" component={StoryVideo} durationInFrames={STORY_TOTAL} fps={STORY_FPS} width={1080} height={1920} />
    {/* 4K master of the story for YouTube (same design, rendered at 2× scale) */}
    <Composition id="GInfinityStory4K" component={StoryVideo} durationInFrames={STORY_TOTAL} fps={STORY_FPS} width={3840} height={2160} />
    {/* The 60-second promo. 16:9 for YouTube, LinkedIn, X, your website */}
    <Composition id="GInfinityPromo" component={GInfinityVideo} durationInFrames={TOTAL_FRAMES} fps={FPS} width={1920} height={1080} />
    {/* 9:16 for Instagram Reels, TikTok, YouTube Shorts, WhatsApp status */}
    <Composition id="GInfinityPromoVertical" component={GInfinityVideo} durationInFrames={TOTAL_FRAMES} fps={FPS} width={1080} height={1920} />
  </>
);
