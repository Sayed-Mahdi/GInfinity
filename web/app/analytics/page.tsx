"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { monthLabel, monthToday, usd } from "@/lib/format";
import type { CategoriesResponse, FinancialSummary, MonthlyResponse } from "@/lib/types";
import { CategoryDonut, MonthlyChart } from "@/components/charts";
import { ErrorBanner, Loading, PageTitle, Panel, PeriodSelect } from "@/components/ui";

export default function AnalyticsPage(){
  const [month,setMonth]=useState("");const [year,setYear]=useState(new Date().getFullYear());const [mounted,setMounted]=useState(false);
  const [data,setData]=useState<{summary:FinancialSummary; categories:CategoriesResponse; monthly:MonthlyResponse}|null>(null);
  const [loading,setLoading]=useState(true);const [error,setError]=useState("");const [tick,setTick]=useState(0);
  const refresh=useCallback(()=>setTick(t=>t+1),[]);
  useEffect(()=>{setMonth(monthToday());setMounted(true)},[]);
  useEffect(()=>{
    if(!mounted) return;
    let cancelled=false;setLoading(true);
    Promise.all([api.summary(month),api.categories(month),api.monthly(year)])
      .then(([summary,categories,monthly])=>{if(!cancelled){setData({summary,categories,monthly});setError("")}})
      .catch(e=>{if(!cancelled){setError(e.message);setData(null)}})
      .finally(()=>{if(!cancelled)setLoading(false)});
    return ()=>{cancelled=true};
  },[month,year,mounted,tick]);
  function changeMonth(m:string){setMonth(m);if(m)setYear(Number(m.slice(0,4)));}
  return <div className="page-stack">
    <PageTitle eyebrow="MONEY / ANALYTICS" title="Understand your money." subtitle="Explore where money flows, month by month." right={<PeriodSelect month={month} onChange={changeMonth}/>}/>
    {error&&<ErrorBanner message={error} onRetry={refresh}/>}
    {loading&&!data?<Loading/>:data&&<>
      <div className="metric-grid metric-three">
        <div className="metric-card"><div className="metric-top"><span>Income</span></div><strong>{usd(data.summary.total_income)}</strong><p>{monthLabel(month)}</p></div>
        <div className="metric-card"><div className="metric-top"><span>Expenses</span></div><strong>{usd(data.summary.total_expenses)}</strong><p>{monthLabel(month)}</p></div>
        <div className="metric-card"><div className="metric-top"><span>Net cash flow</span></div><strong>{usd(data.summary.net_cash_flow)}</strong><p>{monthLabel(month)}</p></div>
      </div>
      <Panel title="Monthly income vs. expenses" sub="12 months of recorded activity." action={<label className="select-label">Year <select value={year} onChange={e=>setYear(Number(e.target.value))}>{Array.from({length:7},(_,i)=>new Date().getFullYear()-3+i).map(y=><option key={y} value={y}>{y}</option>)}{!Array.from({length:7},(_,i)=>new Date().getFullYear()-3+i).includes(year)&&<option value={year}>{year}</option>}</select></label>}>
        <MonthlyChart data={data.monthly}/>
      </Panel>
      <Panel title="Spending by category" sub={monthLabel(month)}><CategoryDonut categories={data.categories.categories}/></Panel>
      <p className="page-footnote">All figures use recorded transactions in PostgreSQL. Charts do not infer future performance.</p>
    </>}
  </div>;
}
