"use client";

import {
  ArrowDownLeft, ArrowLeftRight, ArrowRight, ArrowUpRight,
  ChartNoAxesCombined, ChevronRight, CircleDollarSign, Coins, Landmark,
  Sparkles, Target, TrendingDown, Wallet, ShoppingBag, Zap, CarFront,
  HeartPulse, Utensils, Home, Repeat2, Banknote,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api, request } from "@/lib/api";
import { recognizedMerchant } from "@/components/dashboard-brand-logo";
import { AccountIdentityIcon, FinancialTransactionIcon, categoryIconFor } from "@/components/financial-identity";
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
  /** Linked bank accounts the customer counts in totals (debts already negative). */
  linked: LinkedBalance[];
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

function InsightItem({ icon: Icon, title, detail, chips = [], enhanced = false, merchantLogo = null }: {
  icon: typeof Sparkles; title: string; detail: string;
  chips?: { text: string; tone?: "blue" | "green" | "neutral" }[];
  enhanced?: boolean;
  merchantLogo?: { file: string; name: string } | null;
}) {
  const [merchantImageFailed, setMerchantImageFailed] = useState(false);
  useEffect(() => setMerchantImageFailed(false), [merchantLogo?.file]);
  return <div className="overview-insight-item">
    <span className={`overview-insight-icon ${enhanced ? "overview-insight-icon--minimal" : ""}`}>
      {enhanced && merchantLogo && !merchantImageFailed
        ? <img src={`/g-merchant-v2213/${merchantLogo.file}`} alt={`${merchantLogo.name} logo`}
            width={28} height={28} loading="lazy" onError={() => setMerchantImageFailed(true)}
            style={{ display: "block", width: 28, height: 28, objectFit: "contain" }}/>
        : <Icon size={enhanced ? 19 : 18} strokeWidth={1.75} aria-hidden="true"/>}
    </span>
    <div className="insight-item-body"><strong>{title}</strong><p>{detail}</p>
      {enhanced && chips.length > 0 && <div className="insight-chips">{chips.map((chip, i) =>
        <span key={i} className={`insight-chip tone-${chip.tone || "neutral"}`}>{chip.text}</span>
      )}</div>}
    </div>
    {enhanced && <ChevronRight className="insight-chevron" size={16}/>} 
  </div>;
}

/** Show a percentage only when there is a nonzero previous-month baseline.
 * With a zero baseline, show the real dollar movement instead of an invented %.
 */
function MonthlyMovement({ current, previous, label, expenses = false }: {
  current: number; previous: number | null; label: string; expenses?: boolean;
}) {
  if (previous === null) return <span className="midnight-trend-badge neutral"><small>No prior month in this view</small></span>;
  const change = current - previous;
  const favorable = expenses ? change < 0 : change > 0;
  const kind = Math.abs(change) < 0.005 ? "neutral" : favorable ? "favorable" : "unfavorable";
  const indicator = change > 0 ? "▲" : change < 0 ? "▼" : "•";
  const movement = previous > 0
    ? `${change > 0 ? "+" : ""}${(change / previous * 100).toFixed(1)}%`
    : `${change > 0 ? "+" : change < 0 ? "−" : ""}${usd(Math.abs(change))}`;
  return <span className={`midnight-trend-badge ${kind}`}>
    <span>{indicator} {movement}</span><small>vs. {label}</small>
  </span>;
}

type LinkedBalance = { id: number; name: string; institution: string; type: string; balance: number };
type Connections = { connections: { institution: string; accounts: { id: number; name: string; type: string; currency: string;
  current_balance: string | null; include_in_totals: boolean }[] }[] };
// Plaid reports credit-card and loan balances as the amount owed, so they reduce the total.
const linkedBalances = (data: Connections): LinkedBalance[] => data.connections.flatMap(c => c.accounts
  .filter(a => a.include_in_totals && a.currency === "USD" && a.current_balance !== null && Number.isFinite(Number(a.current_balance)))
  .map(a => ({ id: a.id, name: a.name, institution: c.institution, type: a.type,
    balance: (a.type === "credit" || a.type === "loan" ? -1 : 1) * Number(a.current_balance) })));

function BalanceMovement({ accounts, balance }: { accounts: Account[]; balance: number }) {
  const opening = accounts.reduce((total, account) => total + Number(account.opening_balance), 0);
  const difference = balance - opening;
  const kind = Math.abs(difference) < 0.005 ? "neutral" : difference > 0 ? "favorable" : "unfavorable";
  const mark = difference > 0 ? "▲" : difference < 0 ? "▼" : "•";
  const value = opening > 0
    ? `${difference > 0 ? "+" : ""}${(difference / opening * 100).toFixed(1)}%`
    : `${difference > 0 ? "+" : difference < 0 ? "−" : ""}${usd(Math.abs(difference))}`;
  return <span className={`midnight-trend-badge ${kind}`}>
    <span>{mark} {value}</span><small>since opening balance</small>
  </span>;
}

// Shared local merchant artwork introduced in V2.21.3.
// Match only known merchant names; a category like "Food" is never treated as a brand.
const overviewMerchantMarks = [
  { match: /^uber(?:\s|$)/i, name: "Uber", file: "uber.svg" },
  { match: /^united(?: airlines)?(?:\s|$)/i, name: "United Airlines", file: "unitedairlines.svg" },
  { match: /^starbucks(?:\s|$)/i, name: "Starbucks", file: "starbucks.svg" },
  { match: /^mcdonald[’']?s(?:\s|$)/i, name: "McDonald's", file: "mcdonalds.svg" },
  { match: /^apple(?:\s|$|\.com)/i, name: "Apple", file: "apple.svg" },
] as const;

function OverviewLocalMerchantLogo({ transaction, file, name }: {
  transaction: Transaction; file: string; name: string;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [file]);
  if (failed) {
    return <FinancialTransactionIcon category={transaction.category}
      description={transaction.description} kind={transaction.kind === "expense" ? "expense" : "income"}/>;
  }
  return <span className={`transaction-icon ${transaction.kind}`}
    style={{ borderRadius: 11, overflow: "hidden" }}
    role="img" aria-label={`${name} logo`}>
    <img src={`/g-merchant-v2213/${file}`} alt="" aria-hidden="true"
      width={24} height={24} loading="lazy"
      onError={() => setFailed(true)}
      style={{ display: "block", width: 24, height: 24, objectFit: "contain" }}/>
  </span>;
}

function TransactionIdentity({ transaction, enhanced }: { transaction: Transaction; enhanced: boolean }) {
  if (!enhanced) return <span className={`transaction-icon ${transaction.kind}`}>
    <CircleDollarSign size={17}/>
  </span>;
  const mark = overviewMerchantMarks.find(item =>
    item.match.test((transaction.description || "").trim())
  ) || overviewMerchantMarks.find(item => item.match.test(transaction.category.trim()));
  return mark ? <OverviewLocalMerchantLogo transaction={transaction} file={mark.file} name={mark.name}/>
    : <FinancialTransactionIcon category={transaction.category}
        description={transaction.description} kind={transaction.kind === "expense" ? "expense" : "income"}/>;
}

/** Option 1 — Subtle Curve (Clean). This is a decorative accent, not a data chart.
 * The amounts and month-over-month badges elsewhere in the card are computed
 * from actual recorded transactions; this ornament does not imply price or
 * income fluctuations that were not observed.
 */
function SubtleMetricCurve({ kind }: { kind: "income" | "expense" }) {
  return <svg
    className={`midnight-mini-spark-v23 ${kind}`}
    viewBox="0 0 128 44"
    fill="none"
    aria-hidden="true"
    focusable="false"
  >
    <path
      className="subtle-curve-line"
      d="M 3 34 C 18 29 30 36 43 31 C 55 27 58 20 72 19 C 85 18 93 24 104 17 C 112 13 118 13 125 9"
    />
    <circle className="subtle-curve-end" cx="125" cy="9" r="2.7" />
  </svg>;
}

export default function Overview() {
  const enhanced = true;
  const [month, setMonth] = useState("");
  const [mounted, setMounted] = useState(false);
  const [greeting, setGreeting] = useState("Welcome back.");
  const [data, setData] = useState<OverviewData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  const [range, setRange] = useState<ChartRange>("6M");

  // Browser-local, hydration-safe greeting; refresh it while the page remains open.
  useEffect(() => {
    const updateGreeting = () => {
      const hour = new Date().getHours();
      setGreeting(hour >= 5 && hour < 12 ? "Good morning."
        : hour >= 12 && hour < 17 ? "Good afternoon."
        : hour >= 17 && hour < 21 ? "Good evening." : "Good night.");
    };
    setMonth(monthToday());
    setMounted(true);
    updateGreeting();
    const clock = window.setInterval(updateGreeting, 60_000);
    return () => window.clearInterval(clock);
  }, []);
  const refresh = useCallback(() => setTick(v => v + 1), []);

  useEffect(() => {
    if (!mounted) return;
    let cancelled = false;
    setLoading(true);
    setError("");
    const year = Number((month || monthToday()).slice(0, 4));
    Promise.all([api.summary(month), api.transactions(month), api.categories(month), api.monthly(year), api.accounts(),
      // Linked banks are optional: if they can't load, the rest of the Overview still shows.
      request<Connections>("/api/plaid/connections").catch(() => ({ connections: [] }))])
      .then(([summary, transactions, categories, monthly, accounts, connections]) => {
        // Archived accounts keep their history on the Accounts page but are not tracked here.
        if (!cancelled) setData({ summary, transactions, categories, monthly, accounts: accounts.filter(a => !a.archived),
          linked: linkedBalances(connections) });
      })
      .catch(e => { if (!cancelled) { setData(null); setError(e.message); } })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [month, mounted, tick]);

  const manualBalance = useMemo(() => data?.accounts.reduce((sum, a) => sum + Number(a.balance), 0) || 0, [data]);
  const trackedBalance = useMemo(() => manualBalance + (data?.linked.reduce((sum, a) => sum + a.balance, 0) || 0), [data, manualBalance]);
  const accountCount = (data?.accounts.length || 0) + (data?.linked.length || 0);
  const topCategory = useMemo(() => [...(data?.categories.categories || [])].sort((a, b) => Number(b.total) - Number(a.total))[0], [data]);
  const periodLabel = monthLabel(month);
  const currentMonthIndex = Math.max(0, Number((month || monthToday()).slice(5, 7)) - 1);
  const lastMonth = currentMonthIndex > 0 ? data?.monthly.months[currentMonthIndex - 1] : undefined;
  const currentExpenses = Number(data?.summary.total_expenses ?? 0);
  const percentageShare = topCategory && currentExpenses > 0 ? Math.round(Number(topCategory.total) / currentExpenses * 100) : null;

  const previousMonthLabel = currentMonthIndex > 0 ? `${MONTH_NAMES[currentMonthIndex - 1]} ${data?.monthly.year ?? ""}` : "";

  return <div className="page-stack silver-overview">
    <header className="silver-overview-heading">
      <div>
        <h1>{greeting}</h1>
        <p>A clearer view today. A brighter tomorrow.</p>
      </div>
      <div className="silver-period"><PeriodSelect month={month} onChange={setMonth}/></div>
    </header>

    {error && <ErrorBanner message={error} onRetry={refresh}/>}
    {loading && !data ? <Loading/> : data && <>
      <section className="metric-grid silver-metrics" aria-label="Your financial overview">
        <div className="metric-card silver-metric">
          <span className="metric-icon">{enhanced ? <Wallet size={20} strokeWidth={1.8}/> : <Wallet size={19}/>}</span>
          <div className="midnight-metric-content">
            <span className="metric-caption">Tracked balances</span>
            <strong>{usd(trackedBalance)}</strong>
            <p>Across {accountCount} {accountCount === 1 ? "account" : "accounts"}{data.linked.length ? ` · ${data.linked.length} linked` : ""}</p>
            {enhanced && <BalanceMovement accounts={data.accounts} balance={manualBalance}/>}
          </div>
        </div>
        <div className="metric-card silver-metric">
          <span className="metric-icon">{enhanced ? <ArrowDownLeft size={20} strokeWidth={1.8}/> : <ArrowDownLeft size={19}/>}</span>
          <div className="midnight-metric-content">
            <span className="metric-caption">Income</span>
            <strong>{usd(data.summary.total_income)}</strong><p>{periodLabel}</p>
            {enhanced && <MonthlyMovement current={Number(data.summary.total_income)} previous={lastMonth ? Number(lastMonth.income) : null} label={previousMonthLabel}/>}
          </div>
          {enhanced && <SubtleMetricCurve kind="income"/>}
        </div>
        <div className="metric-card silver-metric">
          <span className="metric-icon">{enhanced ? <ArrowUpRight size={20} strokeWidth={1.8}/> : <ArrowUpRight size={19}/>}</span>
          <div className="midnight-metric-content">
            <span className="metric-caption">Expenses</span>
            <strong>{usd(data.summary.total_expenses)}</strong><p>{periodLabel}</p>
            {enhanced && <MonthlyMovement current={Number(data.summary.total_expenses)} previous={lastMonth ? Number(lastMonth.expenses) : null} label={previousMonthLabel} expenses/>}
          </div>
          {enhanced && <SubtleMetricCurve kind="expense"/>}
        </div>
        <div className="metric-card silver-metric">
          <span className="metric-icon">{enhanced ? <ArrowLeftRight size={20} strokeWidth={1.8}/> : <ArrowLeftRight size={19}/>}</span>
          <div className="midnight-metric-content">
            <span className="metric-caption">Net cash flow</span>
            <strong className={Number(data.summary.net_cash_flow) < 0 ? "negative-text" : ""}>{usd(data.summary.net_cash_flow)}</strong>
            <p>Income less expenses</p>
            {enhanced && <span className="midnight-cash-status">{Number(data.summary.net_cash_flow) === 0 ? "Balanced" : Number(data.summary.net_cash_flow) > 0 ? "Positive cash flow" : "Negative cash flow"}</span>}
          </div>
        </div>
      </section>

      <div className="silver-primary-grid">
        <Panel className="silver-trend-panel" title="Spending trend" action={<div className="trend-range" aria-label="Chart period">
          {(["1M", "3M", "6M", "1Y"] as ChartRange[]).map(option => <button key={option} type="button" aria-pressed={range === option} onClick={() => setRange(option)}>{option}</button>)}
        </div>}>
          <SpendingTrend data={data.monthly} selectedMonth={month} range={range}/>
        </Panel>
        <Panel title="Insights" sub="From your recorded activity" className="silver-insights-panel" action={enhanced ? <ChartNoAxesCombined size={18} className="silver-panel-icon"/> : <Sparkles size={18} className="silver-panel-icon"/>}>
          {topCategory && <InsightItem enhanced={enhanced} icon={enhanced ? categoryIconFor(topCategory.category) : Coins}
            merchantLogo={enhanced ? (overviewMerchantMarks.find(mark => mark.match.test(topCategory.category.trim())) || null) : null}
            title={`${topCategory.category} is your top expense category`} detail={`${usd(topCategory.total)} spent in ${periodLabel.toLowerCase()}.`} chips={[{ text: topCategory.category, tone: "blue" }, { text: usd(topCategory.total) }, ...(percentageShare === null ? [] : [{ text: `${percentageShare}% of spending` }])]}/>}
          <InsightItem icon={Number(data.summary.net_cash_flow) < 0 ? TrendingDown : ChartNoAxesCombined}
            title={Number(data.summary.net_cash_flow) < 0 ? "Expenses exceed income" : "Income covers recorded expenses"}
            detail={`Net cash flow for ${periodLabel.toLowerCase()}: ${usd(data.summary.net_cash_flow)}.`}
            enhanced={enhanced} chips={[{ text: Number(data.summary.net_cash_flow) === 0 ? "Balanced" : Number(data.summary.net_cash_flow) > 0 ? "Positive" : "Negative", tone: Number(data.summary.net_cash_flow) < 0 ? "neutral" : "green" }, { text: `${usd(data.summary.total_income)} income` }, { text: `${usd(data.summary.total_expenses)} expenses` }]}/>
          <InsightItem icon={Target} title={`${data.transactions.length} recent ${data.transactions.length === 1 ? "transaction" : "transactions"}`}
            detail={data.transactions.length >= 100 ? "Showing the latest 100 matching records." : "Recorded for the selected financial period."}
            enhanced={enhanced} chips={[{ text: `${data.transactions.length} transactions`, tone: "blue" }, { text: periodLabel }]}/>
          <p className="insight-disclaimer">Calculated from saved records, not AI advice.</p>
        </Panel>
      </div>

      <div className="silver-secondary-grid">
        <Panel title="Recent transactions" className="silver-transactions-panel" action={<Link href="/transactions" className="subtle-link">View all <ChevronRight size={16}/></Link>}>
          {data.transactions.length === 0 ? <Empty text="No transactions for this period" sub="Choose another month or record a transaction."/> :
            <div className="recent-list silver-recent-list">{data.transactions.slice(0, 5).map(tx => <div key={tx.id} className="recent-row">
              <TransactionIdentity transaction={tx} enhanced={enhanced}/>
              <div className="recent-desc"><strong>{enhanced ? (recognizedMerchant(tx.description || "")?.label || tx.category) : tx.category}</strong><span>{shortDate(tx.transaction_date)} · {tx.account_id ? data.accounts.find(a => a.id === tx.account_id)?.name || "Account" : "Unassigned"}</span></div>
              <span className={`row-amount ${tx.kind === "expense" ? "expense" : "income"}`}>{signedUsd(tx.amount, tx.kind !== "expense")}</span>
            </div>)}</div>}
        </Panel>
        <Panel title="Your accounts" sub="Tracked balances" className="silver-accounts-panel" action={<Link href="/accounts" className="subtle-link">View all <ChevronRight size={16}/></Link>}>
          {accountCount === 0 ? <Empty text="No accounts yet" sub="Add checking, savings, or cash accounts, or link a bank."/> :
            <div className="account-mini-list silver-account-list">{[
              ...data.accounts.map(account => ({ key: `m-${account.id}`, name: account.name, kind: account.account_type, balance: Number(account.balance), accountType: account.account_type })),
              ...data.linked.map(account => ({ key: `l-${account.id}`, name: account.name, kind: `${account.institution} · linked`, balance: account.balance, accountType: "checking" as const })),
            ].slice(0, 4).map(account => <Link href="/accounts" className="account-mini" key={account.key}>
              {enhanced ? <AccountIdentityIcon name={account.name} accountType={account.accountType}/> : <span className="account-mini-icon"><Landmark size={18}/></span>}
              <span className="account-mini-name"><strong>{account.name}</strong><span>{account.kind}</span></span>
              <strong>{usd(account.balance)}</strong><ChevronRight size={15}/>
            </Link>)}</div>}
          <p className="account-note">Legacy transactions remain unassigned until linked to an account.</p>
        </Panel>
      </div>
      <div className="silver-bottom-link"><Link href="/g-ai"><Sparkles size={16}/> Meet G · Your future AI financial assistant <ArrowRight size={16}/></Link><span>{enhanced ? "Personal finance intelligence" : "AI features are not connected yet"}</span></div>
    </>}
  </div>;
}
