"use client";
import { Moon, Sun, ShieldCheck, HardDrive } from "lucide-react";
import { useEffect, useState } from "react";
import { PageTitle, Panel } from "@/components/ui";

export default function SettingsPage(){
  const [theme,setTheme]=useState("dark");
  useEffect(()=>{setTheme(document.documentElement.dataset.theme||"dark")},[]);
  function setMode(mode:string){document.documentElement.dataset.theme=mode;window.localStorage.setItem("ginfinity-theme",mode);setTheme(mode)}
  return <div className="page-stack"><PageTitle eyebrow="YOUR WORKSPACE" title="Settings." subtitle="Make GInfinity feel like yours."/>
    <Panel title="Appearance" sub="Switch between minimalist dark and light themes.">
      <div className="theme-options"><button className={`theme-option ${theme==="dark"?"selected":""}`} onClick={()=>setMode("dark")}><div className="theme-preview theme-preview-dark"><div className="preview-bar"/><div className="preview-blocks"><span/><span/><span/></div></div><Moon size={17}/> Dark <span className="selected-mark">{theme==="dark"?"Selected":""}</span></button>
      <button className={`theme-option ${theme==="light"?"selected":""}`} onClick={()=>setMode("light")}><div className="theme-preview theme-preview-light"><div className="preview-bar"/><div className="preview-blocks"><span/><span/><span/></div></div><Sun size={17}/> Light <span className="selected-mark">{theme==="light"?"Selected":""}</span></button></div>
    </Panel>
    <Panel title="Development status" sub="What this local prototype can currently do."><div className="settings-info"><HardDrive size={21}/><div><strong>Local FastAPI & PostgreSQL</strong><p>Data is stored in the Docker-hosted PostgreSQL database. Theme preferences are saved only in this browser.</p></div></div><div className="settings-info"><ShieldCheck size={21}/><div><strong>Not production ready</strong><p>No login or account-level authorization yet. Do not expose this backend or frontend to a public network or use genuine private financial records during prototyping.</p></div></div></Panel>
  </div>
}
