"use client";
import type { ReactNode } from "react";
import { AlertCircle, ArrowUpRight, LoaderCircle } from "lucide-react";

export function PageTitle({ eyebrow, title, subtitle, right }: { eyebrow?: string; title: string; subtitle?: string; right?: ReactNode }) {
  return <div className="page-heading"><div><div className="eyebrow">{eyebrow || "STALKMONEY / FINANCIAL INTELLIGENCE"}</div><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>{right && <div className="heading-actions">{right}</div>}</div>;
}
export function Panel({ title, sub, action, children, className = "" }: { title?: string; sub?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return <section className={`panel ${className}`}>
    {(title || action) && <div className="panel-header"><div>{title && <h2>{title}</h2>}{sub && <p>{sub}</p>}</div>{action}</div>}
    {children}
  </section>;
}
export function ErrorBanner({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return <div className="error-banner" role="alert"><AlertCircle size={20}/><span>{message}</span>{onRetry && <button className="text-button" onClick={onRetry}>Retry</button>}</div>;
}
export function Loading({ label = "Loading financial data..." }: { label?: string }) {
  return <div className="loading"><LoaderCircle size={20} className="spin"/><span>{label}</span></div>;
}
export function Empty({ text, sub }: { text: string; sub?: string }) {
  return <div className="empty-state"><span className="empty-icon"><ArrowUpRight size={20}/></span><strong>{text}</strong>{sub && <p>{sub}</p>}</div>;
}
export function PeriodSelect({ month, onChange, allowAll = true }: { month: string; onChange: (value: string) => void; allowAll?: boolean }) {
  return <div className="period-control"><label className="sr-only" htmlFor="financial-month">Financial period</label><span className="period-month" data-empty={month ? undefined : ""}><input id="financial-month" type="month" value={month} onChange={e => onChange(e.target.value)}/></span>{allowAll && <button className="pill-button" onClick={() => onChange("")} type="button" aria-pressed={!month}>All time</button>}</div>;
}
