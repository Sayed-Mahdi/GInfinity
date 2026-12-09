"use client";

import { useEffect, useState } from "react";

export type AppearanceStyle = "classic-silver" | "midnight-blue" | "carbon-signal" | "cobalt-pop";
export const APPEARANCE_KEY = "ginfinity-v2-appearance";
export const APPEARANCE_EVENT = "ginfinity-appearance-changed";
export const DEFAULT_APPEARANCE: AppearanceStyle = "carbon-signal"; // matches the StalkMoney brand (black + lime)

export function readAppearance(): AppearanceStyle {
  if (typeof window === "undefined") return DEFAULT_APPEARANCE;
  const saved = window.localStorage.getItem(APPEARANCE_KEY);
  if (
    saved === "classic-silver" ||
    saved === "midnight-blue" ||
    saved === "carbon-signal" ||
    saved === "cobalt-pop"
  ) return saved;
  return DEFAULT_APPEARANCE;
}

export function applyAppearance(value: AppearanceStyle) {
  if (typeof window === "undefined") return;
  document.documentElement.dataset.appearance = value;
  window.localStorage.setItem(APPEARANCE_KEY, value);
  window.dispatchEvent(new Event(APPEARANCE_EVENT));
}

export function useAppearanceStyle(): AppearanceStyle {
  const [style, setStyle] = useState<AppearanceStyle>(DEFAULT_APPEARANCE);
  useEffect(() => {
    const update = () => setStyle(readAppearance());
    update();
    window.addEventListener(APPEARANCE_EVENT, update);
    window.addEventListener("storage", update);
    return () => {
      window.removeEventListener(APPEARANCE_EVENT, update);
      window.removeEventListener("storage", update);
    };
  }, []);
  return style;
}
