"use client";

import { useEffect, useState } from "react";

export type Density = "compact" | "comfortable" | "spacious";
export type Accent = "blue" | "violet" | "teal" | "green" | "silver";
export type Palette = "balanced" | "ocean" | "forest" | "monochrome";
export type PageWidth = "full" | "contained";
export interface AnalyticsPreferences {
  density: Density;
  accent: Accent;
  palette: Palette;
  width: PageWidth;
}
export const DEFAULT_ANALYTICS_PREFERENCES: AnalyticsPreferences = {
  density: "compact", accent: "blue", palette: "balanced", width: "full",
};
export const ACCENT_COLORS: Record<Accent, string> = {
  blue: "#5797f5", violet: "#9b88eb", teal: "#33b7bd", green: "#4aaf91", silver: "#b2c3d9",
};
export const PALETTES: Record<Palette, string[]> = {
  balanced: ["#438af1", "#8771eb", "#d16b8f", "#da9567", "#67af91", "#71acc5", "#9daac2", "#cfb974"],
  ocean: ["#3989ee", "#39a6c7", "#5d78d1", "#7dace5", "#4d9e9e", "#8f86cb", "#b6bfd0", "#638eb2"],
  forest: ["#46ad8f", "#87a969", "#399eae", "#c5a665", "#7a9cc3", "#7cb3a8", "#a39eb6", "#81a378"],
  monochrome: ["#c3cbd7", "#9faebf", "#8494aa", "#6b7e95", "#536b88", "#405b7a", "#8e9db2", "#34455f"],
};
const KEY = "ginfinity-analytics-v211-preferences";
const EVENT = "ginfinity-analytics-preferences-changed";
function valid<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === "string" && allowed.includes(value as T) ? value as T : fallback;
}
export function readAnalyticsPreferences(): AnalyticsPreferences {
  if (typeof window === "undefined") return DEFAULT_ANALYTICS_PREFERENCES;
  try {
    const value = JSON.parse(window.localStorage.getItem(KEY) || "{}") as Partial<AnalyticsPreferences>;
    return {
      density: valid(value.density, ["compact", "comfortable", "spacious"], "compact"),
      accent: valid(value.accent, ["blue", "violet", "teal", "green", "silver"], "blue"),
      palette: valid(value.palette, ["balanced", "ocean", "forest", "monochrome"], "balanced"),
      width: valid(value.width, ["full", "contained"], "full"),
    };
  } catch { return DEFAULT_ANALYTICS_PREFERENCES; }
}
export function saveAnalyticsPreferences(next: AnalyticsPreferences) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(KEY, JSON.stringify(next));
  window.dispatchEvent(new Event(EVENT));
}
export function useAnalyticsPreferences() {
  const [preferences, setPreferences] = useState<AnalyticsPreferences>(DEFAULT_ANALYTICS_PREFERENCES);
  useEffect(() => {
    const refresh = () => setPreferences(readAnalyticsPreferences());
    refresh();
    window.addEventListener(EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => { window.removeEventListener(EVENT, refresh); window.removeEventListener("storage", refresh); };
  }, []);
  function update<K extends keyof AnalyticsPreferences>(key: K, value: AnalyticsPreferences[K]) {
    // Read the current storage value to avoid overwriting another control's change.
    const next = { ...readAnalyticsPreferences(), [key]: value };
    setPreferences(next);
    saveAnalyticsPreferences(next);
  }
  return { preferences, update };
}
