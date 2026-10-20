"use client";
import { ArrowLeft, ArrowRight, Sparkles } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { PageTitle, Panel } from "@/components/ui";

export function ComingSoon({ section, subtitle, description, icon }: { section: string; subtitle: string; description: string; icon: ReactNode }) {
  return <div className="page-stack">
    <PageTitle eyebrow="COMING IN A FUTURE RELEASE" title={section} subtitle={subtitle}/>
    <Panel className="coming-panel"><div className="coming-inner"><div className="coming-icon">{icon}</div><span className="eyebrow">THE NEXT CHAPTER</span><h2>Beautifully simple.<br/>Thoughtfully built.</h2><p>{description}</p><div className="coming-actions"><Link href="/" className="primary-button"><ArrowLeft size={17}/> Back to overview</Link><Link href="/transactions" className="secondary-button">Manage transactions <ArrowRight size={17}/></Link></div><div className="coming-tag"><Sparkles size={15}/> This screen is a design preview, not an active financial service.</div></div></Panel>
  </div>;
}
