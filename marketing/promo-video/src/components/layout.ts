import { useVideoConfig } from "remotion";

/** Layout helper: `u` is 1 at 1080p, so sizes written as `n * u` scale to any resolution. */
export const useLayout = () => {
  const { width, height } = useVideoConfig();
  const vertical = height > width;
  const u = Math.min(width, height) / 1080;
  return { width, height, vertical, u };
};
