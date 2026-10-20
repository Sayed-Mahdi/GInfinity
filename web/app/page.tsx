"use client";

import {
  ArrowDownLeft, ArrowLeftRight, ArrowRight, ArrowUpRight, CalendarDays,
  ChartNoAxesCombined, ChevronRight, CircleDollarSign, Coins, Landmark,
  Leaf, Sparkles, Target, TrendingDown, Wallet,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { monthLabel, monthToday, shortDate, signedUsd, usd } from "@/lib/format";
import type {
  Account, CategoriesResponse, FinancialSummary, MonthlyResponse, Transaction,
} from "@/lib/types";
import { Empty, ErrorBanner, Loading, Panel, PeriodSelect } from "@/components/ui";

interface OverviewData {
  summary: FinancialSummary;
  transactions: Transaction[];
  categories: CategoriesResponse;
  monthly: MonthlyResponse;
  accounts: Account[];
}

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
type ChartRange = "1M" | "3M" | "6M" | "1Y";

function SpendingTrend({ data, selectedMonth, range }: {
  data: MonthlyResponse;
  selectedMonth: string;
  range: ChartRange;
}) {
  const [hovered, setHovered] = useState<number | null>(null);
  const endpoint = selectedMonth ? Math.max(0, Number(selectedMonth.slice(5, 7)) - 1) : 11;
  const count = range === "1M" ? 1 : range === "3M" ? 3 : range === "6M" ? 6 : 12;
  const end = endpoint;
  const start = Math.max(0, end - count + 1);
  const points = data.months.slice(start, end + 1);
  const W = 740, H = 253, L = 52, R = 20, T = 20, B = 42;
  const innerW = W - L - R;
  const innerH = H - T - B;
  const max = Math.max(1, ...points.map(p => Number(p.expenses))) * 1.12;
  const xs = points.map((_, i) => L + (points.length === 1 ? innerW / 2 : i / (points.length - 1) * innerW));
  const ys = points.map(p => T + innerH - Number(p.expenses) / max * innerH);
  const line = xs.map((x, i) => `${i ? "L" : "M"}${x.toFixed(2)} ${ys[i].toFixed(2)}`).join(" ");
  const area = `${line} L ${xs[xs.length - 1] ?? L} ${T + innerH} L ${xs[0] ?? L} ${T + innerH} Z`;
  const highlight = hovered === null ? Math.max(0, points.length - 1) : hovered;
  const item = points[highlight];
  return <div className="spending-trend-chart">
    <div className="spending-main-value">
      <strong>{usd(points.reduce((sum, p) => sum + Number(p.expenses), 0))}</strong>
      <span>Total recorded spending · {range === "1Y" ? `Jan–${MONTH_NAMES[end]} ${data.year}` : range === "1M" ? `${MONTH_NAMES[end]} ${data.year}` : `${MONTH_NAMES[start]}–${MONTH_NAMES[end]} ${data.year}`}</span>
    </div>
    <svg viewBox={`0 0 ${W} ${H}`} className="spending-svg" role="img" aria-label={`Monthly spending trend ${data.year}, ${points.map(p => `${p.month}: ${usd(p.expenses)}`).join(", ")}`}>
      <defs>
        <linearGradient id="ginfinity-spend-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--accent)" stopOpacity=".22"/><stop offset="100%" stopColor="var(--accent)" stopOpacity="0"/></linearGradient>
      </defs>
      {[0, 0.25, 0.5, 0.75, 1].map(t => {
        const y = T + (1 - t) * innerH;
        return <g key={t}>
          <line x1={L} x2={W - R} y1={y} y2={y} className="spending-gridline"/>
          <text x={L - 12} y={y + 4} textAnchor="end" className="spending-axis">{Math.round(max * t).toLocaleString("en-US", { notation: "compact" })}</text>
        </g>;
      })}
      {points.length > 1 && <path d={area} fill="url(#ginfinity-spend-fill)"/>}
      {points.length > 1 && <path d={line} className="spending-line"/>}
      {points.map((p, i) => <g key={p.month} onMouseEnter={() => setHovered(i)} onMouseLeave={() => setHovered(null)}>
        <rect x={Math.max(L, xs[i] - Math.max(20, innerW / (points.length * 2)))} y={T} width={Math.max(36, innerW / points.length)} height={innerH} fill="transparent"/>
        <circle cx={xs[i]} cy={ys[i]} r={i === highlight ? 5.5 : 3} className="spending-dot" opacity={i === highlight ? 1 : .5}/>
        {(points.length < 9 || i % 2 === 0 || i === points.length - 1) && <text x={xs[i]} y={H - 15} textAnchor="middle" className="spending-axis">{MONTH_NAMES[Number(p.month.slice(5)) - 1]}</text>}
      </g>)}
      {item && <g pointerEvents="none">
        <line x1={xs[highlight]} x2={xs[highlight]} y1={Math.max(T, ys[highlight])} y2={T + innerH} className="spending-crosshair"/>
        <rect x={Math.min(W - 152, Math.max(L, xs[highlight] - 75))} y={Math.max(3, ys[highlight] - 49)} width="148" height="35" rx="8" className="spending-tooltip-box"/>
        <text x={Math.min(W - 152, Math.max(L, xs[highlight] - 75)) + 12} y={Math.max(3, ys[highlight] - 49) + 22} className="spending-tooltip-text">{MONTH_NAMES[Number(item.month.slice(5)) - 1]} · {usd(item.expenses)}</text>
      </g>}
    </svg>
    {points.length === 1 && <p className="chart-disclaimer">Showing one month. Select a longer period to compare spending over time.</p>}
  </div>;
}

function InsightItem({ icon: Icon, title, detail }: { icon: typeof Sparkles; title: string; detail: string }) {
  return <div className="overview-insight-item">
    <span className="overview-insight-icon"><Icon size={18} strokeWidth={1.75}/></span>
    <div><strong>{title}</strong><p>{detail}</p></div>
  </div>;
}

export default function Overview() {
  const [month, setMonth] = useState("");
  const [mounted, setMounted] = useState(false);
  const [data, setData] = useState<OverviewData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  const [range, setRange] = useState<ChartRange>("6M");

  useEffect(() => { setMonth(monthToday()); setMounted(true); }, []);
  const refresh = useCallback(() => setTick(v => v + 1), []);

  useEffect(() => {
    if (!mounted) return;
    let cancelled = false;
    setLoading(true);
    setError("");
    const year = Number((month || monthToday()).slice(0, 4));
    Promise.all([api.summary(month), api.transactions(month), api.categories(month), api.monthly(year), api.accounts()])
      .then(([summary, transactions, categories, monthly, accounts]) => {
        if (!cancelled) setData({ summary, transactions, categories, monthly, accounts });
      })
      .catch(e => { if (!cancelled) { setData(null); setError(e.message); } })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [month, mounted, tick]);

  const trackedBalance = useMemo(() => data?.accounts.reduce((sum, a) => sum + Number(a.balance), 0) || 0, [data]);
  const topCategory = useMemo(() => [...(data?.categories.categories || [])].sort((a, b) => Number(b.total) - Number(a.total))[0], [data]);
  const periodLabel = monthLabel(month);

  return <div className="page-stack silver-overview">
    <header className="silver-overview-heading">
      <div>
        <h1>Good morning.</h1>
        <p>A clearer view today. A brighter tomorrow.</p>
      </div>
      <div className="silver-period"><CalendarDays size={16}/><PeriodSelect month={month} onChange={setMonth}/></div>
    </header>

    {error && <ErrorBanner message={error} onRetry={refresh}/>}
    {loading && !data ? <Loading/> : data && <>
      <section className="metric-grid silver-metrics" aria-label="Your financial overview">
        <div className="metric-card silver-metric"><span className="metric-icon"><Wallet size={19}/></span><div><span className="metric-caption">Tracked balances</span><strong>{usd(trackedBalance)}</strong><p>Across {data.accounts.length} {data.accounts.length === 1 ? "account" : "accounts"}</p></div></div>
        <div className="metric-card silver-metric"><span className="metric-icon"><ArrowDownLeft size={19}/></span><div><span className="metric-caption">Income</span><strong>{usd(data.summary.total_income)}</strong><p>{periodLabel}</p></div></div>
        <div className="metric-card silver-metric"><span className="metric-icon"><ArrowUpRight size={19}/></span><div><span className="metric-caption">Expenses</span><strong>{usd(data.summary.total_expenses)}</strong><p>{periodLabel}</p></div></div>
        <div className="metric-card silver-metric"><span className="metric-icon"><ArrowLeftRight size={19}/></span><div><span className="metric-caption">Net cash flow</span><strong className={Number(data.summary.net_cash_flow) < 0 ? "negative-text" : ""}>{usd(data.summary.net_cash_flow)}</strong><p>Income less expenses</p></div></div>
      </section>

      <div className="silver-primary-grid">
        <Panel className="silver-trend-panel" title="Spending trend" action={<div className="trend-range" aria-label="Chart period">
          {(["1M", "3M", "6M", "1Y"] as ChartRange[]).map(option => <button key={option} type="button" aria-pressed={range === option} onClick={() => setRange(option)}>{option}</button>)}
        </div>}>
          <SpendingTrend data={data.monthly} selectedMonth={month} range={range}/>
        </Panel>
        <Panel title="Insights" sub="From your recorded activity" className="silver-insights-panel" action={<Sparkles size={18} className="silver-panel-icon"/>}>
          {topCategory && <InsightItem icon={Coins} title={`${topCategory.category} is your top expense category`} detail={`${usd(topCategory.total)} spent in ${periodLabel.toLowerCase()}.`}/>}
          <InsightItem icon={Number(data.summary.net_cash_flow) < 0 ? TrendingDown : ChartNoAxesCombined}
            title={Number(data.summary.net_cash_flow) < 0 ? "Expenses exceed income" : "Income covers recorded expenses"}
            detail={`Net cash flow for ${periodLabel.toLowerCase()}: ${usd(data.summary.net_cash_flow)}.`}/>
          <InsightItem icon={Target} title={`${data.transactions.length} recent ${data.transactions.length === 1 ? "transaction" : "transactions"}`}
            detail={data.transactions.length >= 100 ? "Showing the latest 100 matching records." : "Recorded for the selected financial period."}/>
          <p className="insight-disclaimer">Calculated from saved records, not AI advice.</p>
        </Panel>
      </div>

      <div className="silver-secondary-grid">
        <Panel title="Recent transactions" className="silver-transactions-panel" action={<Link href="/transactions" className="subtle-link">View all <ChevronRight size={16}/></Link>}>
          {data.transactions.length === 0 ? <Empty text="No transactions for this period" sub="Choose another month or record a transaction."/> :
            <div className="recent-list silver-recent-list">{data.transactions.slice(0, 5).map(tx => <div key={tx.id} className="recent-row">
              <span className={`transaction-icon ${tx.kind}`}><CircleDollarSign size={17}/></span>
              <div className="recent-desc"><strong>{tx.category}</strong><span>{shortDate(tx.transaction_date)} · {tx.account_id ? data.accounts.find(a => a.id === tx.account_id)?.name || "Account" : "Unassigned"}</span></div>
              <span className={`row-amount ${tx.kind}`}>{signedUsd(tx.amount, tx.kind === "income")}</span>
            </div>)}</div>}
        </Panel>
        <Panel title="Your accounts" sub="Tracked balances" className="silver-accounts-panel" action={<Link href="/accounts" className="subtle-link">View all <ChevronRight size={16}/></Link>}>
          {data.accounts.length === 0 ? <Empty text="No accounts yet" sub="Add checking, savings, or cash accounts."/> :
            <div className="account-mini-list silver-account-list">{data.accounts.slice(0, 4).map(account => <Link href="/accounts" className="account-mini" key={account.id}>
              <span className="account-mini-icon"><Landmark size={18}/></span>
              <span className="account-mini-name"><strong>{account.name}</strong><span>{account.account_type}</span></span>
              <strong>{usd(account.balance)}</strong><ChevronRight size={15}/>
            </Link>)}</div>}
          <p className="account-note">Legacy transactions remain unassigned until linked to an account.</p>
        </Panel>
      </div>
      <div className="silver-bottom-link"><Link href="/g-ai"><Sparkles size={16}/> Meet G · Your future AI financial assistant <ArrowRight size={16}/></Link><span>AI features are not connected yet</span></div>
    </>}
  </div>;
}
