"use client";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Plus, Wallet } from "lucide-react";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { dateToday, shortDate, usd } from "@/lib/format";
import type { Account, AccountType, Transfer } from "@/lib/types";
import { Empty, ErrorBanner, Loading, PageTitle, Panel } from "@/components/ui";

export default function AccountsPage() {
  const [accounts,setAccounts] = useState<Account[]>([]);
  const [transfers,setTransfers] = useState<Transfer[]>([]);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const [busy,setBusy] = useState(false);
  const [tick,setTick] = useState(0);
  const [name,setName] = useState("");
  const [type,setType] = useState<AccountType>("checking");
  const [opening,setOpening] = useState("0.00");
  const [from,setFrom] = useState("");
  const [to,setTo] = useState("");
  const [amount,setAmount] = useState("");
  const [transferDate,setTransferDate] = useState("");
  const [description,setDescription] = useState("");
  useEffect(() => {setTransferDate(dateToday());}, []);
  const reload = useCallback(() => setTick(n => n+1), []);
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([api.accounts(),api.transfers()])
      .then(([a,t]) => {if(!cancelled){setAccounts(a);setTransfers(t);setError("");}})
      .catch(e=>{if(!cancelled)setError(e.message)})
      .finally(()=>{if(!cancelled)setLoading(false)});
    return ()=>{cancelled=true};
  },[tick]);
  const total = accounts.reduce((sum,a)=>sum+Number(a.balance),0);
  async function createAccount(event: FormEvent) {
    event.preventDefault();setNotice("");setBusy(true);
    try {
      if(!name.trim()) throw new Error("Enter an account name.");
      await api.createAccount({name:name.trim(),account_type:type,currency:"USD",opening_balance:opening});
      setName("");setOpening("0.00");setNotice("Account created.");reload();
    } catch(e){setNotice((e as Error).message)} finally {setBusy(false)}
  }
  async function createTransfer(event: FormEvent) {
    event.preventDefault();setNotice("");setBusy(true);
    try {
      if(!from||!to) throw new Error("Select both accounts.");
      if(from===to) throw new Error("Choose different source and destination accounts.");
      if(!(Number(amount)>0)) throw new Error("Amount must be greater than zero.");
      const source = accounts.find(a=>a.id===Number(from));
      if(source && Number(amount)>Number(source.balance)) throw new Error("Insufficient recorded account balance. The server does not yet enforce overdraft limits.");
      await api.createTransfer({source_account_id:Number(from),destination_account_id:Number(to),amount,transfer_date:transferDate,description:description.trim()||null});
      setAmount("");setDescription("");setFrom("");setTo("");setNotice("Transfer recorded. Total combined balance is unchanged.");reload();
    } catch(e){setNotice((e as Error).message)} finally {setBusy(false)}
  }
  return <div className="page-stack">
    <PageTitle eyebrow="MONEY / ACCOUNTS" title="Your accounts." subtitle="Every balance, one simple view."/>
    {error && <ErrorBanner message={error} onRetry={reload}/>}
    <div className="single-summary"><div><span>Combined tracked account balances</span><strong>{usd(total)}</strong><p>USD · Calculated from your opening balances, linked transactions, and transfers.</p></div><Wallet size={28}/></div>
    {loading && accounts.length===0 ? <Loading/> : <div className="account-card-grid">
      {accounts.length ? accounts.map(a=><div className="account-card" key={a.id}><span className="account-kind"><Wallet size={17}/> {a.account_type}</span><h3>{a.name}</h3><strong>{usd(a.balance)}</strong><p>Opening balance {usd(a.opening_balance)}</p></div>) : <div className="account-card"><Empty text="No accounts yet" sub="Create your first account below."/></div>}
    </div>}
    {notice && <div className="notice" role="status">{notice}</div>}
    <div className="panel-grid form-grid">
      <Panel title="Add an account" sub="Checking, savings, and cash accounts in USD.">
        <form className="field-stack" onSubmit={createAccount}>
          <label>Account name<input value={name} onChange={e=>setName(e.target.value)} required maxLength={100} placeholder="e.g. Everyday Checking"/></label>
          <label>Account type<select value={type} onChange={e=>setType(e.target.value as AccountType)}><option value="checking">Checking</option><option value="savings">Savings</option><option value="cash">Cash</option></select></label>
          <label>Opening balance (USD)<input type="number" step="0.01" value={opening} onChange={e=>setOpening(e.target.value)} required/></label>
          <button type="submit" className="primary-button" disabled={busy}><Plus size={17}/> Create account</button>
        </form>
      </Panel>
      <Panel title="Transfer money" sub="Move money between your own accounts without changing income or expenses.">
        <form className="field-stack" onSubmit={createTransfer}>
          <div className="form-two"><label>From<select value={from} onChange={e=>setFrom(e.target.value)} required><option value="">Choose account</option>{accounts.map(a=><option key={a.id} value={a.id}>{a.name} ({usd(a.balance)})</option>)}</select></label>
          <label>To<select value={to} onChange={e=>setTo(e.target.value)} required><option value="">Choose account</option>{accounts.filter(a=>String(a.id)!==from).map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label></div>
          <div className="form-two"><label>Amount (USD)<input type="number" min="0.01" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)} required/></label><label>Transfer date<input type="date" value={transferDate} onChange={e=>setTransferDate(e.target.value)} required/></label></div>
          <label>Description (optional)<input value={description} onChange={e=>setDescription(e.target.value)} maxLength={500} placeholder="Savings transfer"/></label>
          <button type="submit" className="primary-button" disabled={busy||accounts.length<2}><ArrowLeftRight size={17}/> Transfer funds</button>
        </form>
      </Panel>
    </div>
    <Panel title="Transfer history" sub="Latest recorded transfers · All time">
      {!transfers.length ? <Empty text="No transfers yet" sub="Your transfers will appear here."/> : <div className="recent-list">{transfers.map(t=><div key={t.id} className="recent-row"><span className="transaction-icon"><ArrowLeftRight size={17}/></span><div className="recent-desc"><strong>{accounts.find(a=>a.id===t.source_account_id)?.name||"Unknown"} → {accounts.find(a=>a.id===t.destination_account_id)?.name||"Unknown"}</strong><span>{shortDate(t.transfer_date)}{t.description ? ` · ${t.description}` : ""}</span></div><strong>{usd(t.amount)}</strong></div>)}</div>}
    </Panel>
    <p className="page-footnote">This prototype shows recorded account balances, not bank-verified balances. Transfers do not enforce overdraft limits on the backend yet.</p>
  </div>
}
