"use client";
import { Moon, Sun, ShieldCheck, HardDrive, KeyRound } from "lucide-react";
import { useEffect, useState } from "react";
import { PageTitle, Panel } from "@/components/ui";

export default function SettingsPage() {
  const [theme, setTheme] = useState("dark");
  useEffect(() => { setTheme(document.documentElement.dataset.theme || "dark"); }, []);
  function setMode(mode: string) {
    document.documentElement.dataset.theme = mode;
    window.localStorage.setItem("ginfinity-theme", mode);
    setTheme(mode);
  }
  return <div className="page-stack">
    <PageTitle eyebrow="YOUR WORKSPACE" title="Settings." subtitle="Make GInfinity feel like yours." />
    <Panel title="Appearance" sub="Switch between minimalist dark and light themes.">
      <div className="theme-options">
        <button className={`theme-option ${theme === "dark" ? "selected" : ""}`} onClick={() => setMode("dark")}><div className="theme-preview theme-preview-dark"><div className="preview-bar"/><div className="preview-blocks"><span/><span/><span/></div></div><Moon size={17}/> Dark <span className="selected-mark">{theme === "dark" ? "Selected" : ""}</span></button>
        <button className={`theme-option ${theme === "light" ? "selected" : ""}`} onClick={() => setMode("light")}><div className="theme-preview theme-preview-light"><div className="preview-bar"/><div className="preview-blocks"><span/><span/><span/></div></div><Sun size={17}/> Light <span className="selected-mark">{theme === "light" ? "Selected" : ""}</span></button>
      </div>
    </Panel>
    <Panel title="Development security" sub="Current authentication milestone.">
      <div className="settings-info"><KeyRound size={21}/><div><strong>Personal sign-in</strong><p>Clerk development sign-in supports Google, email verification, and managed password recovery. Log out using the sidebar. Production security review is still required.</p></div></div>
      <div className="settings-info"><HardDrive size={21}/><div><strong>Database</strong><p>Financial records are isolated by user and stored in your local Docker-hosted PostgreSQL database.</p></div></div>
      <div className="settings-info"><ShieldCheck size={21}/><div><strong>Not public-ready</strong><p>Do not expose this prototype to the internet or add genuine private financial data. Additional security testing and production authentication are required.</p></div></div>
    </Panel>
  </div>;
}
