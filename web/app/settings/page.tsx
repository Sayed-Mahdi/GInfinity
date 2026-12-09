"use client";
import { Check, Moon, Sun, ShieldCheck, HardDrive, KeyRound, Palette } from "lucide-react";
import { useEffect, useState } from "react";
import { applyAppearance, useAppearanceStyle, type AppearanceStyle } from "@/lib/appearance";
import { PageTitle, Panel } from "@/components/ui";
import { AnalyticsPreferencesControls } from "@/components/analytics-preferences-controls";
import { YourDataPanel } from "@/components/your-data-panel";

const STYLE_CHOICES: { id: AppearanceStyle; name: string; description: string }[] = [
  { id: "carbon-signal", name: "Carbon Signal (default)", description: "Matte carbon black with sharp lime accents." },
  { id: "midnight-blue", name: "Midnight Blue", description: "Luminous blue, refined depth, and live financial insights." },
  { id: "cobalt-pop", name: "Cobalt Pop", description: "Bright white and electric cobalt blue." },
  { id: "classic-silver", name: "Classic Silver", description: "Your original minimal black-and-silver design." },
];

export default function SettingsPage() {
  const [theme, setTheme] = useState("dark");
  const style = useAppearanceStyle();
  useEffect(() => { setTheme(document.documentElement.dataset.theme || "dark"); }, []);
  function setMode(mode: string) {
    document.documentElement.dataset.theme = mode;
    window.localStorage.setItem("ginfinity-theme", mode);
    setTheme(mode);
  }
  return <div className="page-stack">
    <PageTitle eyebrow="YOUR WORKSPACE" title="Settings." subtitle="Make StalkMoney feel like yours." />
    <Panel title="Appearance" sub="Choose your dashboard design. Switch back at any time.">
      <div className="appearance-style-options" role="group" aria-label="Dashboard design">
        {STYLE_CHOICES.map(choice => <button type="button" key={choice.id}
          className={`appearance-choice ${choice.id === style ? "selected" : ""}`}
          aria-pressed={style === choice.id} onClick={() => {
            applyAppearance(choice.id);
            // Show each new design in its intended palette on first selection.
            // The existing Color mode buttons still allow manual switching.
            if (choice.id === "carbon-signal") setMode("dark");
            if (choice.id === "cobalt-pop") setMode("light");
          }}>
          <div className={`appearance-art ${choice.id}`} aria-hidden="true">
            <div className="appearance-art-sidebar"><span/><span/><span/><span/></div>
            <div className="appearance-art-main">
              <span className="appearance-art-heading"/>
              <div className="appearance-art-metrics"><i/><i/><i/></div>
              <div className="appearance-art-panels"><span className="appearance-art-graph"><b/><b/><b/></span><span/></div>
            </div>
          </div>
          <div className="appearance-choice-title"><strong>{choice.name}</strong>{style === choice.id && <span className="appearance-choice-selected"><Check size={13}/> Active</span>}</div>
          <p>{choice.description}</p>
        </button>)}
      </div>
      <p className="appearance-description"><Palette size={15}/> Switching designs only changes the interface. Your accounts, records, and financial calculations stay the same.</p>
      <div className="appearance-mode-heading">Color mode</div>
      <div className="theme-options">
        <button type="button" className={`theme-option ${theme === "dark" ? "selected" : ""}`} aria-pressed={theme === "dark"} onClick={() => setMode("dark")}><div className="theme-preview theme-preview-dark"><div className="preview-bar"/><div className="preview-blocks"><span/><span/><span/></div></div><Moon size={17}/> Dark <span className="selected-mark">{theme === "dark" ? "Selected" : ""}</span></button>
        <button type="button" className={`theme-option ${theme === "light" ? "selected" : ""}`} aria-pressed={theme === "light"} onClick={() => setMode("light")}><div className="theme-preview theme-preview-light"><div className="preview-bar"/><div className="preview-blocks"><span/><span/><span/></div></div><Sun size={17}/> Light <span className="selected-mark">{theme === "light" ? "Selected" : ""}</span></button>
      </div>
    </Panel>
    <Panel title="Analytics customization" sub="Control chart colors, page density, and width. Preferences are saved on this device.">
      <AnalyticsPreferencesControls/>
    </Panel>
    <YourDataPanel/>
    <Panel title="Development security" sub="Current authentication milestone.">
      <div className="settings-info"><KeyRound size={21}/><div><strong>Personal sign-in</strong><p>Clerk development sign-in supports Google, email verification, and managed password recovery. Log out using the sidebar. Production security review is still required.</p></div></div>
      <div className="settings-info"><HardDrive size={21}/><div><strong>Database</strong><p>Financial records are isolated by user and stored in your local Docker-hosted PostgreSQL database.</p></div></div>
      <div className="settings-info"><ShieldCheck size={21}/><div><strong>Not public-ready</strong><p>Do not expose this prototype to the internet or add genuine private financial data. Additional security testing and production authentication are required.</p></div></div>
    </Panel>
  </div>;
}
