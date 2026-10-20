"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight, CalendarDays, Check, CheckCircle2, Clock3, Info, RefreshCw,
  Repeat2, ShieldCheck, TrendingUp, Undo2, X, AlertCircle,
} from "lucide-react";
import { request } from "@/lib/api";
import { Empty, ErrorBanner, Loading, PageTitle, Panel } from "@/components/ui";

type Status = "confirmed" | "likely" | "review" | "ignored" | "possibly_ended";
type Decision = "confirmed" | "ignored" | null;
type Subscription = {
  key: string; merchant: string; account_id: number | null;
  payment_count: number; last_payment_date: string;
  latest_amount: string; previous_amount: string | null; price_change: string | null;
  frequency: string | null; next_due_estimate: string | null; monthly_equivalent: string | null;
  status: Status; decision: Decision; confidence: "high" | "medium" | "low";
  reason: string; is_known_provider: boolean;
};
type Report = {
  summary: {
    likely_active: number; needs_review: number; possibly_ended: number;
    monthly_estimate: string; annualized_estimate: string; price_increases: number;
  };
  items: Subscription[];
  notice: string;
};
type Filter = "all" | "recognized" | "review" | "ignored";

const money = (value: string | number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(Number(value));
const prettyDate = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
const labels: Record<Status, string> = {
  confirmed: "Confirmed", likely: "Likely recurring", review: "Needs review",
  ignored: "Ignored", possibly_ended: "Possibly ended",
};

export default function SubscriptionsPage() {
  const [data, setData] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [notice, setNotice] = useState("");

  const reload = useCallback(async () => {
    setError("");
    try { setData(await request<Report>("/api/subscriptions")); }
    catch (e) { setError((e as Error).message); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void reload(); }, [reload]);

  async function decide(item: Subscription, action: "confirm" | "ignore" | "reset") {
    setBusy(item.key); setError(""); setNotice("");
    try {
      await request(`/api/subscriptions/${encodeURIComponent(item.key)}`, {
        method: "PUT", body: JSON.stringify({ action }),
      });
      await reload();
      setNotice(action === "confirm" ? `${item.merchant} confirmed.` :
                action === "ignore" ? `${item.merchant} hidden from subscription estimates.` :
                `Review reset for ${item.merchant}.`);
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(null); }
  }

  const items = (data?.items || []).filter(item => {
    if (filter === "all") return item.status !== "ignored";
    if (filter === "recognized") return item.status === "likely" || item.status === "confirmed";
    if (filter === "review") return item.status === "review" || item.status === "possibly_ended";
    return item.status === "ignored";
  });

  return <div className="page-stack">
    <PageTitle eyebrow="MONEY / SUBSCRIPTION INTELLIGENCE" title="Know what renews."
      subtitle="One transaction history powers both your Expenses and Subscriptions views."
      right={<button type="button" className="subtle-action" onClick={() => {setLoading(true); void reload();}} disabled={loading}>
        <RefreshCw size={16}/> Refresh
      </button>}/>

    {error && <ErrorBanner message={error} onRetry={() => { setLoading(true); void reload(); }}/>} 
    {notice && <div className="subs-toast" role="status"><CheckCircle2 size={17}/>{notice}</div>}
    {loading && !data ? <Loading label="Checking recurring transactions..."/> : data && <>
      <div className="subs-information" role="note" aria-label="How subscription expenses are counted">
        <ShieldCheck size={18}/>
        <p><strong>One transaction. Two useful views.</strong> Subscription Intelligence reads the payments already recorded in your <Link href="/transactions">Transactions</Link>. It never creates a second expense. Monthly and annual figures below are <strong>projections, not additional charges</strong>. To add new transaction history, use <Link href="/imports">Import Statement</Link> once; no separate subscription upload is needed.</p>
      </div>
      <div className="subs-stats">
        <div className="subs-stat"><span>Likely active subscriptions</span><strong>{data.summary.likely_active}</strong><small>Detected or confirmed from transactions</small></div>
        <div className="subs-stat"><span>Estimated monthly cost</span><strong>{money(data.summary.monthly_estimate)}</strong><small>Projection from expenses already recorded</small></div>
        <div className="subs-stat"><span>Estimated annual cost</span><strong>{money(data.summary.annualized_estimate)}</strong><small>Not added to your expense total</small></div>
        <div className="subs-stat"><span>Needs your review</span><strong>{data.summary.needs_review + data.summary.possibly_ended}</strong><small>Unverified or possibly ended</small></div>
      </div>

      <Panel title="Your recurring payments" sub="Decisions stay private to your GInfinity account.">
        <div className="subs-tabs" role="group" aria-label="Filter recurring payments">
          {([
            ["all", "Overview"], ["recognized", "Likely / confirmed"],
            ["review", "Review"], ["ignored", "Ignored"],
          ] as [Filter,string][]).map(([value, label]) =>
            <button type="button" key={value} aria-pressed={filter === value}
              className={`subs-tab ${filter === value ? "selected" : ""}`} onClick={() => setFilter(value)}>{label}</button>)}
        </div>
        {items.length === 0 ?
          <div className="subs-empty">
            <div className="subs-empty-icon"><Repeat2 size={23}/></div>
            <h3>{data.items.length === 0 ? "No recurring subscriptions detected yet" : "Nothing in this view"}</h3>
            <p>{data.items.length === 0 ?
              "No separate subscription upload is needed. Import transaction history once, then return here to see detected recurring charges. Two or more months often help." :
              "Try another filter or add more transaction history."}</p>
            <Link href="/imports" className="subs-link">Import a statement <ArrowRight size={15}/></Link>
          </div> :
          <div className="subs-list">{items.map(item => {
            const increase = Number(item.price_change || 0);
            return <article key={item.key} className="subs-item">
              <div className="subs-item-top">
                <div className="subs-logo" aria-hidden="true">{item.merchant.slice(0, 1).toUpperCase()}</div>
                <div className="subs-item-name"><h3>{item.merchant}</h3><span className={`subs-status subs-${item.status}`}>{labels[item.status]}</span></div>
                <div className="subs-price"><strong>{money(item.latest_amount)}</strong><span>Last charge{item.frequency ? ` · ${item.frequency}` : ""}</span></div>
              </div>
              <div className="subs-details">
                <span><Clock3 size={14}/>{item.payment_count} recorded payment{item.payment_count === 1 ? "" : "s"}</span>
                <span><CalendarDays size={14}/>Last: {prettyDate(item.last_payment_date)}</span>
                {item.next_due_estimate && <span><CalendarDays size={14}/>Next estimate: {prettyDate(item.next_due_estimate)}</span>}
                {increase > 0 && <span className="subs-price-increase"><TrendingUp size={14}/>Last charge up {money(item.price_change!)}</span>}
              </div>
              <p className="subs-reason">{item.reason}. {item.monthly_equivalent && `Approx. ${money(item.monthly_equivalent)}/month equivalent.`}</p>
              <div className="subs-actions">
                {item.decision !== "confirmed" && <button type="button" onClick={() => void decide(item, "confirm")} disabled={busy !== null} className="subs-primary"><Check size={15}/> Confirm</button>}
                {item.decision !== "ignored" && <button type="button" onClick={() => void decide(item, "ignore")} disabled={busy !== null} className="subs-secondary"><X size={15}/> Not a subscription</button>}
                {item.decision !== null && <button type="button" onClick={() => void decide(item, "reset")} disabled={busy !== null} className="subs-secondary"><Undo2 size={15}/> Reset</button>}
              </div>
            </article>;
          })}</div>}
      </Panel>
      <div className="subs-information"><ShieldCheck size={18}/>
        <p><strong>Private, review-first analysis.</strong> {data.notice} Regular bills and transfers are excluded from automatic counting. No subscription is cancelled or modified by these actions.</p>
      </div>
      <p className="page-footnote"><Info size={13} style={{verticalAlign: "middle"}}/> We analyze up to 24 months of recorded expense history (maximum 10,000 transactions). A price change between two charges may reflect a plan change or variable billing, not necessarily a provider-wide increase.</p>
    </>}
    {!loading && !data && !error && <Empty text="No subscription information available" sub="Try refreshing this page."/>}
  </div>;
}
