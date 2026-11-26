"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { ArrowDownRight, ArrowLeftRight, ArrowUpRight, SlidersHorizontal } from "lucide-react";
import { api } from "@/lib/api";
import { monthLabel, monthToday, usd } from "@/lib/format";
import type { CategoriesResponse, FinancialSummary, MonthlyResponse } from "@/lib/types";
import { ACCENT_COLORS, PALETTES, useAnalyticsPreferences } from "@/lib/analytics-preferences";
import { AnalyticsPreferencesControls } from "@/components/analytics-preferences-controls";
import { CompactCategoryDonut, CompactMonthlyBars, MonthlyBreakdown } from "@/components/analytics-visuals";
import { ErrorBanner, Loading, PeriodSelect } from "@/components/ui";
import styles from "./analytics.module.css";

const yearOptions = (selected: number) => Array.from(new Set([
  ...Array.from({length:7},(_,i)=>new Date().getFullYear()-4+i), selected,
])).sort((a,b)=>b-a);

export default function AnalyticsPage() {
  const [month, setMonth] = useState("");
  const [year, setYear] = useState(new Date().getFullYear());
  const [ready,setReady] = useState(false);
  const [data,setData] = useState<{summary:FinancialSummary;categories:CategoriesResponse;monthly:MonthlyResponse}|null>(null);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState("");
  const [tick,setTick] = useState(0);
  const [customizing,setCustomizing] = useState(false);
  const {preferences, update} = useAnalyticsPreferences();
  const refresh = useCallback(()=>setTick(t=>t+1),[]);
  useEffect(()=>{const current=monthToday();setMonth(current);setYear(Number(current.slice(0,4)));setReady(true);},[]);
  useEffect(()=>{
    if(!ready)return;
    let cancelled=false;
    setLoading(true);
    Promise.all([api.summary(month),api.categories(month),api.monthly(year)])
      .then(([summary,categories,monthly])=>{if(!cancelled){setData({summary,categories,monthly});setError("");}})
      .catch(e=>{if(!cancelled){setError(e instanceof Error ? e.message : "Could not load analytics");setData(null);}})
      .finally(()=>{if(!cancelled)setLoading(false);});
    return ()=>{cancelled=true;};
  },[month,year,ready,tick]);
  function chooseMonth(m:string) { setMonth(m);if(m)setYear(Number(m.slice(0,4))); }
  const palette = PALETTES[preferences.palette];
  // Chart colors are configurable; header/category glyphs remain the same minimal icon style as Overview.
  const [incomeColor,expenseColor] = preferences.palette === "monochrome"
    ? ["#b0c6e1", "#788aa3"] : preferences.palette === "forest"
      ? ["#4baa99", "#bb846d"] : preferences.palette === "ocean"
        ? ["#3b95e3", "#7b8dcf"] : ["#518dec", "#d16b8f"];
  const accent = ACCENT_COLORS[preferences.accent];
  const vars = {"--analytics-accent":accent,"--analytics-income":incomeColor,"--analytics-expense":expenseColor} as CSSProperties;
  const current = data?.summary;
  return <div className={styles.analyticsPage} data-density={preferences.density} data-width={preferences.width} style={vars}>
    <header className={styles.header}>
      <div className={styles.headerText}><h1>Analytics</h1></div>
      <div className={styles.headerActions}>
        <PeriodSelect month={month} onChange={chooseMonth} allowAll={false}/>
        <button type="button" className={styles.customizeBtn} aria-expanded={customizing} aria-controls="analytics-customize-panel" onClick={()=>setCustomizing(v=>!v)}><SlidersHorizontal size={16}/> Customize</button>
      </div>
    </header>
    {customizing && <aside id="analytics-customize-panel" className={styles.customizePanel} aria-label="Customize analytics appearance">
      <div className={styles.customizeHeader}><strong>Customize Analytics</strong><button type="button" onClick={()=>setCustomizing(false)} aria-label="Close customization">Close</button></div>
      <AnalyticsPreferencesControls/>
    </aside>}
    {error && <ErrorBanner message={error} onRetry={refresh}/>}
    {loading&&!data ? <Loading/> : current && data && <>
      <section className={styles.metrics} aria-label="Financial summary">
        <div className={styles.metric}><span className={styles.metricIcon}><ArrowUpRight size={20} strokeWidth={1.7}/></span><div className={styles.metricMain}><span>Income</span><strong>{usd(current.total_income)}</strong><small>{monthLabel(month)}</small></div></div>
        <div className={styles.metric}><span className={styles.metricIcon}><ArrowDownRight size={20} strokeWidth={1.7}/></span><div className={styles.metricMain}><span>Expenses</span><strong>{usd(current.total_expenses)}</strong><small>{monthLabel(month)}</small></div></div>
        <div className={styles.metric}><span className={styles.metricIcon}><ArrowLeftRight size={20} strokeWidth={1.7}/></span><div className={styles.metricMain}><span>Net cash flow</span><strong>{usd(current.net_cash_flow)}</strong><small>{monthLabel(month)}</small></div></div>
      </section>
      <div className={styles.chartsRow}>
        <section className={styles.card} aria-label="Monthly income and expenses chart">
          <div className={styles.sectionHeader}><div><h2>Monthly income vs. expenses</h2><p>Recorded activity for {year}.</p></div>
            <label className={styles.yearSelect}><span>Year</span><select value={year} onChange={e=>setYear(Number(e.target.value))}>{yearOptions(year).map(y=><option value={y} key={y}>{y}</option>)}</select></label>
          </div>
          <CompactMonthlyBars data={data.monthly} incomeColor={incomeColor} expenseColor={expenseColor}/>
        </section>
        <section className={styles.card} aria-label="Spending by category chart">
          <div className={styles.sectionHeader}><div><h2>Spending by category</h2><p>{monthLabel(month)}</p></div></div>
          <CompactCategoryDonut categories={data.categories.categories} colors={palette}/>
        </section>
      </div>
      <section className={`${styles.card} ${styles.breakdownCard}`} aria-label="Monthly financial breakdown">
        <div className={styles.sectionHeader}><div><h2>Monthly breakdown</h2><p>Income, expenses, and net cash flow by month · {year}</p></div>
          <span className={styles.tableHint}>Scroll within table for all 12 months</span>
        </div>
        <MonthlyBreakdown data={data.monthly}/>
      </section>
      <p className={styles.disclaimer}>Based on your recorded financial activity. No forecast or estimated transaction values are shown.</p>
    </>}
  </div>;
}
