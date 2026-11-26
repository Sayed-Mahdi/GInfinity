"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, ArrowUpRight, Check, CheckCircle2, ChevronDown, CircleHelp, CreditCard, EyeOff, Link2, Plus, RefreshCw, Search, ShieldCheck, X, Loader2, MoreHorizontal, Undo2 } from "lucide-react";
import { request } from "@/lib/api";
import { SubscriptionBrandLogo } from "@/components/subscription-brand-logo";
import { normalizeSubscriptionMerchant, resolveSubscriptionBrand } from "@/lib/subscription-brand-catalog";
import s from "./subscriptions.module.css";

type Status = "confirmed" | "likely" | "review" | "ignored" | "possibly_ended";
type Subscription = { key: string; merchant: string; latest_amount: string; frequency: string | null; monthly_equivalent: string | null; last_payment_date: string; next_due_estimate: string | null; payment_count: number; status: Status; reason: string };
type Report = { summary: {likely_active: number; needs_review: number; monthly_estimate: string; annualized_estimate: string}; items: Subscription[] };
type Manual = {id: number; name: string; amount: string; frequency: string; next_due: string | null; status: "active" | "paused" | "cancelled"; notes: string | null; source: string};
type Draft = {name: string; amount: string; frequency: string; next_due: string; status: "active" | "paused" | "cancelled"; notes: string};
type BankTransaction = {id:number; institution:string; name:string; merchant_name:string|null; date:string; amount:string; pending:boolean; category:string};
type BankResponse = {transactions:BankTransaction[]};
type ConnectionsResponse = {connections: Array<{id:number; institution:string; last_transactions_sync_at:string|null}>};
type Source = "manual" | "recorded" | "bank_test";
type PartnerStatus = {ready:boolean; provider:string; mode:"staging"|"production"|"unconfigured"};
type PartnerSession = {session_url:string; provider:string};
type View = "active" | "review" | "ended";
type Row = {key:string; name:string; amount:number; month:number; frequency:string; due:string|null; status:string; source:Source; manual?:Manual; detected?:Subscription; sampleCount?:number};
const blank:Draft={name:"",amount:"",frequency:"monthly",next_due:"",status:"active",notes:""};
const money=(n:number)=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(n);
const prettyDate=(date:string|null)=>date && /^\d{4}-\d{2}-\d{2}$/.test(date)?new Date(`${date}T12:00:00`).toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric"}):"—";
const monthly=(amount:number,frequency:string)=>amount*({weekly:52/12,monthly:1,quarterly:1/3,yearly:1/12}[frequency as "weekly"|"monthly"|"quarterly"|"yearly"]??0);
const knownSubscriptionNames=new Set(["netflix","spotify","applemusic","appletv","icloud","youtube","youtubemusic","disneyplus","hulu","max","paramountplus","peacock","amazonprime","primevideo","audible","crunchyroll","openai","anthropic","perplexity","notion","adobe","microsoft","dropbox","google","canva","figma","nordvpn","expressvpn","protonvpn","patreon","twitch","discord","xbox","playstation","steam","nytimes","newyorktimes","medium","substack"]);
const unqualified=/(?:credit card|loan payment|payroll|transfer|payment to|atm |withdrawal|deposit|cash advance|bank fee|wire)/i;

/** Sandbox-only *candidate* recognition from cached transactions; not proof of enrollment.
 * Never pulls a single purchase into subscriptions, and never posts to the ledger. */
function testCandidates(transactions:BankTransaction[]):Row[] {
  const byName=new Map<string,BankTransaction[]>();
  for (const tx of transactions) {
    if(tx.pending || Number(tx.amount)<=0 || !/^\d{4}-\d{2}-\d{2}$/.test(tx.date))continue;
    const name=(tx.merchant_name||tx.name||"").trim();
    if(!name || unqualified.test(name) || unqualified.test(tx.category||""))continue;
    const merchant=normalizeSubscriptionMerchant(name);
    if(merchant.length<4)continue;
    const key=`${tx.institution||"Bank"}::${merchant}`;
    byName.set(key,[...(byName.get(key)||[]),tx]);
  }
  const result:Row[]=[];
  for(const [key,list] of byName){
    const arr=[...list].sort((a,b)=>a.date.localeCompare(b.date));
    const name=arr[0].merchant_name||arr[0].name;
    const known=knownSubscriptionNames.has(resolveSubscriptionBrand(name)?.slug||"");
    if(arr.length<(known?2:3))continue;
    const amounts=arr.map(t=>Number(t.amount));
    const avg=amounts.reduce((sum,x)=>sum+x,0)/amounts.length;
    if(!Number.isFinite(avg)||avg<=0 || amounts.some(x=>Math.abs(x-avg)/avg>.16))continue;
    const intervals=arr.slice(1).map((t,i)=>(Date.parse(`${t.date}T12:00:00Z`)-Date.parse(`${arr[i].date}T12:00:00Z`))/86400000);
    let freq="";
    if(intervals.every(x=>x>=6&&x<=9))freq="weekly";
    else if(intervals.every(x=>x>=26&&x<=35))freq="monthly";
    else if(intervals.every(x=>x>=80&&x<=100))freq="quarterly";
    // Same 350–380 day window as backend/subscription_engine.py.
    else if(intervals.every(x=>x>=350&&x<=380))freq="yearly";
    if(!freq)continue;
    result.push({key:`bank-${key}`,name,amount:avg,month:monthly(avg,freq),frequency:freq,due:null,status:"Suggested · Sandbox",source:"bank_test",sampleCount:arr.length});
  }
  return result;
}
function label(source:Source){return source==="manual"?"Manual":source==="recorded"?"Recorded transactions":"Bank · Sandbox"}
function statusClass(status:string){return status==="Active"||status==="Confirmed"?s.good:status.startsWith("Suggested")||status==="Needs review"?s.review:s.quiet}

export default function SubscriptionsPage(){
 const[data,setData]=useState<Report|null>(null);
 const[manual,setManual]=useState<Manual[]>([]);
 const[bank,setBank]=useState<BankTransaction[]>([]);
 // Review decisions for simulated Plaid suggestions are view-only and never touch bank records.
 const[sandboxReviews,setSandboxReviews]=useState<Record<string,"reviewed"|"dismissed">>({});
 const[bankWarning,setBankWarning]=useState("");
 const[linkedBankCount,setLinkedBankCount]=useState<number|null>(null);
 const[loading,setLoading]=useState(true);
 const[error,setError]=useState("");
 const[notice,setNotice]=useState("");
 const[busy,setBusy]=useState(false);
 const[view,setView]=useState<View>("active");
 const[source,setSource]=useState<"all"|Source>("all");
 const[search,setSearch]=useState("");
 const[dialog,setDialog]=useState<"editor"|"manage"|"permission"|"partner"|null>(null);
 const[editing,setEditing]=useState<Manual|null>(null);
 const[selected,setSelected]=useState<Row|null>(null);
 const[draft,setDraft]=useState<Draft>(blank);
 const[alreadyCancelled,setAlreadyCancelled]=useState(false);
 const[partnerStatus,setPartnerStatus]=useState<PartnerStatus|null>(null);
 const[permission,setPermission]=useState(false);
 const[partnerUrl,setPartnerUrl]=useState<string|null>(null);
 const[partnerBusy,setPartnerBusy]=useState(false);
 const[partnerError,setPartnerError]=useState("");
 const reload=useCallback(async()=>{
   setError("");
   try{
     const [a,b]=await Promise.all([request<Report>("/api/subscriptions"),request<Manual[]>("/api/manual-subscriptions")]);
     setData(a);setManual(b);
   }catch(e){setError((e as Error).message)}finally{setLoading(false)}
   // The old subscription endpoints must keep working even if Plaid is not installed.
   try{
     const [tx, conn]=await Promise.all([
       request<BankResponse>("/api/plaid/transactions?limit=200"),
       request<ConnectionsResponse>("/api/plaid/connections")
     ]);
     setBank(Array.isArray(tx.transactions)?tx.transactions:[]);
     setLinkedBankCount(Array.isArray(conn.connections)?conn.connections.length:0);
     setBankWarning("");
   }catch(e){setBank([]);setLinkedBankCount(null);setBankWarning("Bank test activity unavailable. Manual subscription tracking still works.")}
 },[]);
 useEffect(()=>{void reload()},[reload]);
 useEffect(()=>{
   let active=true;
   request<PartnerStatus>("/api/cancellation-partner/status")
     .then(result=>{if(active)setPartnerStatus(result)})
     .catch(()=>{if(active)setPartnerStatus({ready:false,provider:"ScribeUp",mode:"unconfigured"})});
   return()=>{active=false};
 },[]);
 const rows=useMemo(()=>{
   const m:Row[]=manual.map(x=>({key:`manual-${x.id}`,name:x.name,amount:Number(x.amount),month:monthly(Number(x.amount),x.frequency),frequency:x.frequency,due:x.next_due,status:x.status==="active"?"Active":x.status==="paused"?"Paused":"Cancelled",source:"manual",manual:x}));
   const d:Row[]=(data?.items||[]).map(x=>({key:`recorded-${x.key}`,name:x.merchant,amount:Number(x.latest_amount),month:Number(x.monthly_equivalent||0),frequency:x.frequency||"Unknown",due:x.next_due_estimate,status:x.status==="confirmed"?"Confirmed":x.status==="likely"?"Detected recurring":x.status==="possibly_ended"?"Possibly ended":x.status==="ignored"?"Ignored":"Needs review",source:"recorded",detected:x}));
   const test=testCandidates(bank).map(x=>({...x,status:sandboxReviews[x.key]==="reviewed"?"Reviewed · Sandbox":sandboxReviews[x.key]==="dismissed"?"Dismissed · Sandbox":x.status}));
   return [...m,...d,...test];
 },[manual,data,bank,sandboxReviews]);
 const visible=useMemo(()=>rows.filter(x=>{
   const matchesView=view==="active"?["Active","Confirmed","Detected recurring"].includes(x.status):view==="review"?["Needs review","Possibly ended","Suggested · Sandbox","Reviewed · Sandbox"].includes(x.status):["Paused","Cancelled","Ignored","Dismissed · Sandbox"].includes(x.status);
   return matchesView && (source==="all"||x.source===source) && `${x.name} ${x.source} ${x.frequency}`.toLowerCase().includes(search.trim().toLowerCase());
 }).sort((a,b)=>a.name.localeCompare(b.name)),[rows,view,source,search]);
 // Do not double count subscriptions reported in both the manual schedule and recorded transactions.
 const realActive=rows.filter(x=>x.source!=="bank_test"&&["Active","Confirmed","Detected recurring"].includes(x.status));
 const total=new Map<string,number>();
 for(const row of [...realActive].sort((a,b)=>a.source==="manual"?-1:b.source==="manual"?1:0)){
   const key=normalizeSubscriptionMerchant(row.name);if(!total.has(key))total.set(key,row.month);
 }
 const realMonthly=[...total.values()].reduce((a,b)=>a+b,0);
 const sandboxCount=rows.filter(x=>x.source==="bank_test").length;
 const needsReview=rows.filter(x=>["Needs review","Possibly ended","Suggested · Sandbox"].includes(x.status)).length;
 const duplicateHints=realActive.length-total.size;
 const updateDraft=(key:keyof Draft,val:string)=>setDraft(old=>({...old,[key]:val}));
 function openEditor(item?:Manual){setEditing(item||null);setDraft(item?{name:item.name,amount:item.amount,frequency:item.frequency,next_due:item.next_due||"",status:item.status,notes:item.notes||""}:{...blank});setDialog("editor");setError("");}
 function openManage(item:Row){setSelected(item);setAlreadyCancelled(false);setDialog("manage");}
 function reviewSandbox(item:Row,action:"reviewed"|"dismissed"|"reset"){
   if(item.source!=="bank_test")return;
   setSandboxReviews(old=>{
     const next={...old};
     if(action==="reset")delete next[item.key];else next[item.key]=action;
     return next;
   });
   setNotice(action==="reviewed"?`${item.name} marked as a recurring Sandbox pattern for this session. No real subscription was confirmed.`:action==="dismissed"?`${item.name} dismissed from Sandbox suggestions for this session. No cancellation was requested.`:`Review reset for ${item.name}.`);
 }
 function keepReal(item:Row){
   if(item.source==="bank_test")return;
   setNotice(`Keeping ${item.name} in subscription tracking. Provider billing is unchanged.`);
 }
 function beginCancellation(item:Row){
   if(item.source==="bank_test" || !["Active","Confirmed"].includes(item.status))return;
   setSelected(item);setPermission(false);setPartnerError("");setPartnerUrl(null);setDialog("permission");
 }
 async function launchCancellation(){
   if(!selected||!permission||partnerBusy||selected.source==="bank_test")return;
   setPartnerBusy(true);setPartnerError("");
   try{
     const result=await request<PartnerSession>("/api/cancellation-partner/session",{
       method:"POST",body:JSON.stringify({
         approved:true, merchant:selected.name, source:selected.source,
         acknowledgment:"OPEN_EMBEDDED_PROVIDER_SESSION"
       })
     });
     setPartnerUrl(result.session_url);setDialog("partner");
   }catch(e){setPartnerError((e as Error).message)}finally{setPartnerBusy(false)}
 }
 async function save(e:React.FormEvent){e.preventDefault();if(busy)return;setBusy(true);setError("");try{await request(`/api/manual-subscriptions${editing?`/${editing.id}`:""}`,{method:editing?"PUT":"POST",body:JSON.stringify({...draft,next_due:draft.next_due||null,notes:draft.notes||null})});setNotice(editing?"Subscription updated in GInfinity.":"Subscription added. No bank charge or transaction created.");setDialog(null);await reload()}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 async function changeManualStatus(item:Manual,status:Draft["status"]){if(busy)return;setBusy(true);setError("");try{await request(`/api/manual-subscriptions/${item.id}`,{method:"PUT",body:JSON.stringify({name:item.name,amount:item.amount,frequency:item.frequency,next_due:item.next_due,status,notes:item.notes})});setNotice(`Marked ${item.name} ${status} in GInfinity. This does not change the provider's billing.`);setDialog(null);await reload()}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 async function deleteManual(item:Manual){
   if(busy || !window.confirm(`Remove ${item.name} from GInfinity subscription tracking? This does not cancel billing or delete transaction history.`))return;
   setBusy(true);setError("");
   try{await request(`/api/manual-subscriptions/${item.id}`,{method:"DELETE"});setNotice("Manual subscription tracking record removed. Provider billing and recorded transactions were not changed.");setDialog(null);await reload()}
   catch(e){setError((e as Error).message)}finally{setBusy(false)}
 }
 async function decide(item:Subscription,action:"confirm"|"ignore"|"reset"){if(busy)return;setBusy(true);setError("");try{await request(`/api/subscriptions/${encodeURIComponent(item.key)}`,{method:"PUT",body:JSON.stringify({action})});setNotice(action==="ignore"?"Hidden from subscription tracking; provider billing is unaffected.":"Subscription review updated.");setDialog(null);await reload()}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 return <div className={s.page}>
   <header className={s.toolbar}><div><h1 className={s.pageTitle}>Subscriptions</h1><p className={s.subtitle}>Recurring services and memberships · No ordinary purchases</p></div><div className={s.topActions}><Link className={s.secondaryButton} href="/accounts"><Link2 size={15}/> Bank connections</Link><button className={s.primaryButton} onClick={()=>openEditor()}><Plus size={16}/> Add subscription</button><button className={s.squareButton} onClick={()=>void reload()} aria-label="Refresh subscriptions" title="Refresh subscriptions"><RefreshCw size={16}/></button></div></header>
   {error&&<div className={s.error} role="alert">{error}</div>}{notice&&<div className={s.notice} role="status">{notice}</div>}
   <section className={s.metrics} aria-label="Subscription summary">
     <div className={s.metric}><span>Tracked subscriptions</span><strong>{total.size}</strong><small>Active · Real/manual records</small></div>
     <div className={s.metric}><span>Estimated monthly</span><strong>{money(realMonthly)}</strong><small>Real/manual estimate · No extra charge</small></div>
     <div className={s.metric}><span>Estimated annually</span><strong>{money(realMonthly*12)}</strong><small>Based on estimated renewals</small></div>
     <div className={s.metric}><span>To review</span><strong>{needsReview}</strong><small>{sandboxCount} Sandbox recurring pattern{sandboxCount===1?"":"s"}</small></div>
   </section>
   <section className={s.panel}>
     <div className={s.panelHead}><div><h2>My subscriptions</h2><p>Recurring services only · Bank test suggestions require repeated matching charges.</p>{linkedBankCount!==null&&<p className={s.bankStatus}><span className={linkedBankCount>0?s.connectionDot:s.disconnectedDot}/>{linkedBankCount>0?`${linkedBankCount} Sandbox bank connection${linkedBankCount===1?"":"s"} · ${bank.length} cached transaction${bank.length===1?"":"s"} checked · ${rows.filter(x=>x.source==="bank_test").length} recurring suggestion${rows.filter(x=>x.source==="bank_test").length===1?"":"s"}`:"No test bank connected · You can still track subscriptions manually"}</p>}</div><span className={s.count}>{visible.length} shown</span></div>
     <div className={s.filters}><nav aria-label="Subscription status filters" className={s.segmented}>{([['active','Active'],['review','Review suggestions'],['ended','Inactive / ignored']] as [View,string][]).map(([value,label])=><button key={value} type="button" className={view===value?s.selected:""} onClick={()=>setView(value)}>{label}</button>)}</nav><div className={s.tools}><label className={s.search}><Search size={15}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search subscriptions" aria-label="Search subscriptions"/></label><label className={s.sourceSelect}><span className={s.srOnly}>Data source</span><select value={source} onChange={e=>setSource(e.target.value as typeof source)}><option value="all">All sources</option><option value="manual">Manual</option><option value="recorded">Recorded</option><option value="bank_test">Bank · Sandbox</option></select><ChevronDown size={14}/></label></div></div>
     <div className={s.listArea}>
       <div className={s.listHead}><span>Subscription</span><span>Billing</span><span>Next charge</span><span>Source</span><span>Amount</span><span></span></div>
       {loading&&!data?<div className={s.empty}>Loading subscriptions…</div>:visible.length===0?<div className={s.empty}><CreditCard size={23}/><strong>{view==="active"?"No active subscriptions found":"Nothing to show here"}</strong><p>{view==="active"?"Add a subscription manually, or review recurring-payment suggestions. A single bank purchase does not count as a subscription.":"Recurring patterns need multiple similar charges; one-off purchases stay in Transactions. If your bank is connected, this does not mean syncing failed."}</p>{view==="active"&&<button type="button" className={s.emptyAction} onClick={()=>setView("review")}>Review suggestions <ArrowUpRight size={13}/></button>}</div>:visible.map(item=><div className={s.subscriptionRow} key={item.key}>
         <div className={s.service}><SubscriptionBrandLogo name={item.name} className={s.logo}/><div className={s.serviceText}><strong>{item.name}</strong><span className={statusClass(item.status)}>{item.status}</span></div></div>
         <span className={s.frequency}>{item.frequency}</span><span className={s.next}>{prettyDate(item.due)}</span>
         <span className={s.source}><i className={item.source==="manual"?s.manualDot:item.source==="bank_test"?s.testDot:s.recordedDot}/>{label(item.source)}</span>
         <strong className={s.amount}>{money(item.amount)}</strong>
         <div className={s.rowButtons}>
           {item.source==="bank_test" && item.status==="Suggested · Sandbox"?<>
             <button type="button" className={s.reviewKeep} disabled={busy} aria-label={`Review ${item.name} as recurring in Sandbox`} title="Review recurring test pattern" onClick={()=>reviewSandbox(item,"reviewed")}><Check size={16}/></button>
             <button type="button" className={s.reviewReject} disabled={busy} aria-label={`Dismiss ${item.name} Sandbox suggestion`} title="Not a subscription · Sandbox" onClick={()=>reviewSandbox(item,"dismissed")}><X size={16}/></button>
           </>:item.source==="bank_test" && (item.status==="Reviewed · Sandbox"||item.status==="Dismissed · Sandbox")?<button type="button" className={s.reviewReset} title="Undo Sandbox review" aria-label={`Undo review for ${item.name}`} onClick={()=>reviewSandbox(item,"reset")}><Undo2 size={15}/></button>
           :item.detected && (item.status==="Needs review" || item.status==="Detected recurring")?<>
             <button type="button" className={s.reviewKeep} disabled={busy} aria-label={`Confirm ${item.name} is a subscription`} title="Confirm recurring" onClick={()=>void decide(item.detected!,"confirm")}><Check size={16}/></button>
             <button type="button" className={s.reviewReject} disabled={busy} aria-label={`Not a subscription: ${item.name}`} title="Not a subscription" onClick={()=>void decide(item.detected!,"ignore")}><X size={16}/></button>
           </>:item.status==="Active" || item.status==="Confirmed"?<>
             <button type="button" className={s.reviewKeep} title={`Keep ${item.name}`} aria-label={`Keep ${item.name}`} onClick={()=>keepReal(item)}><Check size={16}/></button>
             <button type="button" onClick={()=>beginCancellation(item)} className={s.cancelIcon} title={`Request cancellation: ${item.name}`} aria-label={`Request cancellation of ${item.name}`}><X size={16}/></button>
           </>:null}
           <button type="button" onClick={()=>openManage(item)} className={s.manageIcon} title={`Manage ${item.name}`} aria-label={`Manage ${item.name}`}><MoreHorizontal size={17}/></button>
         </div>
       </div>)}
     </div>
     {duplicateHints>0&&<div className={s.hint}><AlertCircle size={14}/> {duplicateHints} potential duplicate subscription{duplicateHints===1?"":"s"} omitted from the estimate. Review your manual and recorded entries.</div>}
     {bankWarning&&<div className={s.hint}><AlertCircle size={14}/> {bankWarning}</div>}
   </section>
   <p className={s.footer}><ShieldCheck size={14}/> Sandbox records are simulated and cannot be cancelled. Real cancellations use a supported embedded partner, require your approval, and remain unconfirmed until the provider completes the request.</p>
   {dialog&&<div className={s.backdrop} onMouseDown={e=>{if(e.target===e.currentTarget&&!busy&&!partnerBusy){setDialog(null);setPartnerUrl(null)}}}><section className={`${s.dialog} ${dialog==="partner"?s.partnerDialog:""}`} role="dialog" aria-modal="true" aria-label={dialog==="editor"?"Edit subscription":dialog==="permission"?"Authorize cancellation":dialog==="partner"?"Subscription cancellation manager":"Manage subscription"}>
     <div className={s.dialogHeader}><div><h2>{dialog==="editor"?(editing?"Edit subscription":"Add subscription"):dialog==="permission"?`Cancel ${selected?.name||"subscription"}`:dialog==="partner"?"Subscription cancellation":"Manage "+(selected?.name||"subscription")}</h2><p>{dialog==="editor"?"Manually tracked. No bank transaction will be created.":dialog==="permission"?"Permission is required before opening the embedded cancellation provider.":dialog==="partner"?"Complete your request in the secure provider view below.":"Manage tracking and subscription details."}</p></div><button aria-label="Close" className={s.squareButton} onClick={()=>{setDialog(null);setPartnerUrl(null)}} disabled={busy||partnerBusy}><X size={18}/></button></div>
     {dialog==="editor"?<form onSubmit={e=>void save(e)} className={s.form}><label>Service name<input required maxLength={120} value={draft.name} onChange={e=>updateDraft("name",e.target.value)} placeholder="Netflix"/></label><div className={s.two}><label>Amount (USD)<input required type="number" min="0.01" max="10000000" step="0.01" value={draft.amount} onChange={e=>updateDraft("amount",e.target.value)}/></label><label>Billing cycle<select value={draft.frequency} onChange={e=>updateDraft("frequency",e.target.value)}><option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="quarterly">Quarterly</option><option value="yearly">Yearly</option></select></label></div><div className={s.two}><label>Next renewal<input type="date" value={draft.next_due} onChange={e=>updateDraft("next_due",e.target.value)}/></label><label>Status<select value={draft.status} onChange={e=>updateDraft("status",e.target.value as Draft["status"])}><option value="active">Active</option><option value="paused">Paused</option><option value="cancelled">Cancelled (tracking only)</option></select></label></div><label>Notes<textarea maxLength={500} value={draft.notes} onChange={e=>updateDraft("notes",e.target.value)}/></label><div className={s.modalFooter}><button type="button" className={s.secondaryButton} onClick={()=>setDialog(null)}>Close</button><button type="submit" className={s.primaryButton} disabled={busy}><Check size={15}/> {busy?"Saving…":"Save subscription"}</button></div></form>:dialog==="permission"&&selected?<div className={s.permissionBody}>
       <div className={s.manageSummary}><SubscriptionBrandLogo name={selected.name} className={s.logo}/><div><strong>{selected.name}</strong><span>{money(selected.amount)} · {selected.frequency}</span></div></div>
       <p>Authorize GInfinity to open ScribeUp's embedded subscription manager so you can request cancellation of this subscription without leaving GInfinity.</p>
       <label className={s.checkbox}><input type="checkbox" checked={permission} onChange={e=>setPermission(e.target.checked)} /> I authorize GInfinity to create a secure ScribeUp session using my account identifier.</label>
       {partnerStatus?.ready?<p className={s.small}>{partnerStatus.mode==="staging"?"ScribeUp staging mode: testing only; no live cancellation will occur.":"The provider may require additional verification. Approval does not mean that billing has stopped."}</p>:<p className={s.partnerUnavailable}>Cancellation integration awaiting ScribeUp partnership credentials. No request will be sent until access is configured.</p>}
       {partnerError&&<p role="alert" className={s.error}>{partnerError}</p>}
       <div className={s.modalFooter}><button className={s.secondaryButton} type="button" onClick={()=>setDialog(null)} disabled={partnerBusy}>Back</button><button className={s.primaryButton} type="button" disabled={!permission || partnerBusy || !partnerStatus?.ready} onClick={()=>void launchCancellation()}>{partnerBusy?<Loader2 size={15}/>:<ShieldCheck size={15}/>} {partnerBusy?"Connecting…":partnerStatus?.mode==="staging"?"Open staging manager":"Approve and continue"}</button></div>
     </div>:dialog==="partner"&&partnerUrl?<div className={s.partnerBody}>
       <p className={s.small}>Request cancellation in the embedded provider. The GInfinity account is not marked cancelled until a verified confirmation is available.</p>
       <iframe className={s.partnerFrame} src={partnerUrl} title="ScribeUp subscription management" referrerPolicy="no-referrer" allow="clipboard-write" />
       <div className={s.modalFooter}><button type="button" className={s.secondaryButton} onClick={()=>{setPartnerUrl(null);setDialog(null);void reload()}}>Close manager</button></div>
     </div>:selected&&<div className={s.manageContent}>
       <div className={s.manageSummary}><SubscriptionBrandLogo name={selected.name} className={s.logo}/><div><strong>{money(selected.amount)} · {selected.frequency}</strong><span>{label(selected.source)} · {selected.status}</span></div></div>
       <div className={s.guidance}><CircleHelp size={18}/><p>To actually stop charges, sign in to the merchant or app-store account where you subscribed and follow its cancellation steps. GInfinity's bank connection has no permission to cancel merchant contracts.</p></div>
       {selected.source!=="bank_test"&&["Active","Confirmed"].includes(selected.status)&&<button type="button" className={s.dangerButton} onClick={()=>beginCancellation(selected)}><X size={14}/> Request cancellation in GInfinity</button>}
       {selected.manual?<><label className={s.checkbox}><input type="checkbox" checked={alreadyCancelled} onChange={e=>setAlreadyCancelled(e.target.checked)}/> I have already cancelled with the provider (or this is a local test record).</label><div className={s.modalFooter}><button type="button" className={s.secondaryButton} onClick={()=>openEditor(selected.manual)}>Edit</button>{selected.manual.status!=="active"&&<button type="button" className={s.secondaryButton} disabled={busy} onClick={()=>void changeManualStatus(selected.manual!,"active")}>Mark active</button>}{selected.manual.status!=="cancelled"&&<button type="button" className={s.dangerButton} disabled={!alreadyCancelled||busy} onClick={()=>void changeManualStatus(selected.manual!,"cancelled")}>Mark cancelled in GInfinity</button>}<button type="button" className={s.deleteButton} disabled={busy} onClick={()=>void deleteManual(selected.manual!)}>Delete tracking record</button></div></>:selected.detected?<><p className={s.small}>This subscription was inferred from recorded transactions. Neither hiding it nor changing its review status stops charges.</p><div className={s.modalFooter}><button type="button" className={s.secondaryButton} disabled={busy} onClick={()=>void decide(selected.detected!,"confirm")}>Confirm recurring</button><button type="button" className={s.secondaryButton} disabled={busy} onClick={()=>void decide(selected.detected!,"ignore")}><EyeOff size={15}/> Not a subscription</button><button type="button" className={s.secondaryButton} disabled={busy} onClick={()=>void decide(selected.detected!,"reset")}>Reset review</button></div></>:<p className={s.small}><CheckCircle2 size={14}/> Sandbox suggestion only. No real subscription has been verified, and no real funds are moved.</p>}
     </div>}
   </section></div>}
 </div>;
}
