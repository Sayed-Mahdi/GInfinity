import { loadFont } from "@remotion/fonts";
import { staticFile } from "remotion";

// Same pairing as the app: a clean sans for UI text, an elegant serif for headlines.
// Fonts ship in public/fonts (Inter and Instrument Serif, SIL Open Font License), so renders
// look identical on every computer and work offline.
loadFont({ family: "Inter", url: staticFile("fonts/Inter-Variable-latin.woff2"), weight: "100 900" });
loadFont({ family: "Instrument Serif", url: staticFile("fonts/InstrumentSerif-Regular-latin.woff2"), weight: "400" });
loadFont({ family: "Instrument Serif", url: staticFile("fonts/InstrumentSerif-Italic-latin.woff2"), weight: "400", style: "italic" });

export const fonts = {
  sans: `Inter, "Segoe UI", Arial, sans-serif`,
  serif: `"Instrument Serif", Georgia, "Times New Roman", serif`,
};

// StalkMoney "Midnight Blue" palette (web/app/midnight-blue.css).
export const colors = {
  bg: "#070b12",
  bg2: "#0d1a2b",
  surface: "#101925",
  surfaceSoft: "#172439",
  border: "#26354b",
  text: "#f4f7ff",
  muted: "#aab9d0",
  accent: "#3d97ff",
  accentDeep: "#1f74e0",
  accentGlow: "rgba(61,151,255,.45)",
  positive: "#39d6aa",
  negative: "#ff708c",
  lime: "#e6ff57",
};

export const accentGradient = "linear-gradient(100deg, #7cc0ff 0%, #3d97ff 45%, #39d6aa 100%)";

/** Smooth "Apple-style" ease used for camera moves. */
export const EASE = [0.33, 0, 0.15, 1] as const;
