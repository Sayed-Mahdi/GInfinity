"use client";

import { ACCENT_COLORS, useAnalyticsPreferences, type Density, type PageWidth, type Palette } from "@/lib/analytics-preferences";
import styles from "@/app/analytics/analytics.module.css";

const densities: { key: Density; text: string }[] = [
  { key: "compact", text: "Compact" }, { key: "comfortable", text: "Comfortable" }, { key: "spacious", text: "Spacious" },
];
const palettes: { key: Palette; text: string }[] = [
  { key: "balanced", text: "Balanced" }, { key: "ocean", text: "Ocean" },
  { key: "forest", text: "Forest" }, { key: "monochrome", text: "Silver" },
];
const widths: { key: PageWidth; text: string }[] = [
  { key: "full", text: "Full width" }, { key: "contained", text: "Contained" },
];

export function AnalyticsPreferencesControls() {
  const { preferences, update } = useAnalyticsPreferences();
  return <div className={styles.customControls}>
    <fieldset className={styles.controlField}><legend>Page density</legend>
      <div className={styles.choiceRow}>{densities.map(o => <button type="button" key={o.key} aria-pressed={preferences.density === o.key}
        className={styles.choice} data-selected={preferences.density === o.key} onClick={() => update("density", o.key)}>{o.text}</button>)}</div>
    </fieldset>
    <fieldset className={styles.controlField}><legend>Accent color</legend>
      <div className={styles.swatches}>{(Object.entries(ACCENT_COLORS) as [keyof typeof ACCENT_COLORS, string][]).map(([name, color]) =>
        <button type="button" key={name} aria-label={`${name} accent`} title={`${name} accent`} aria-pressed={preferences.accent === name}
          onClick={() => update("accent", name)} className={styles.swatch} data-selected={preferences.accent === name}
          style={{ backgroundColor: color }}/>)}</div>
    </fieldset>
    <fieldset className={styles.controlField}><legend>Chart palette</legend>
      <div className={styles.choiceRow}>{palettes.map(o => <button type="button" key={o.key} aria-pressed={preferences.palette === o.key}
        className={styles.choice} data-selected={preferences.palette === o.key} onClick={() => update("palette", o.key)}>{o.text}</button>)}</div>
    </fieldset>
    <fieldset className={styles.controlField}><legend>Page width</legend>
      <div className={styles.choiceRow}>{widths.map(o => <button type="button" key={o.key} aria-pressed={preferences.width === o.key}
        className={styles.choice} data-selected={preferences.width === o.key} onClick={() => update("width", o.key)}>{o.text}</button>)}</div>
    </fieldset>
    <p className={styles.controlFootnote}>These settings personalize Analytics only. Sidebar and Overview icons remain consistent with your minimalist design.</p>
  </div>;
}
