"use client";
import { Check, Edit3, Plus, RotateCcw, Search, Trash2, X } from "lucide-react";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { dateToday, monthLabel, monthToday, shortDate, signedUsd } from "@/lib/format";
import type { Account, Transaction, TransactionInput, TransactionKind } from "@/lib/types";
import { Empty, ErrorBanner, Loading, PageTitle, Panel, PeriodSelect } from "@/components/ui";

const blank = (today: string): TransactionInput => ({ kind:"expense",amount:"",category:"",description:null,transaction_date:today,account_id:null });

export default function TransactionsPage() {
  const [month,setMonth] = useState("");
  const [mounted,setMounted] = useState(false);
  const [search,setSearch] = useState("");
  const [rows,setRows] = useState<Transaction[]>([]);
  const [accounts,setAccounts] = useState<Account[]>([]);
  const [form,setForm] = useState<TransactionInput>(blank(""));
  const [editingId,setEditingId] = useState<number|null>(null);
  const [loading,setLoading] = useState(true);
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState("");
  const [error,setError] = useState("");
  const [tick,setTick] = useState(0);
  const reload=useCallback(()=>setTick(n=>n+1),[]);
  useEffect(()=>{
    const q=new URLSearchParams(window.location.search).get("q") || "";
    setSearch(q);
    setMonth(q ? "" : monthToday());
    setForm(blank(dateToday()));
    setMounted(true);
  },[]);
  useEffect(()=>{
    if(!mounted) return;
    let cancelled=false;setLoading(true);
    Promise.all([api.transactions(month),api.accounts()])
      .then(([transactions,accounts])=>{if(!cancelled){setRows(transactions);setAccounts(accounts);setError("");}})
      .catch(e=>{if(!cancelled)setError(e.message)})
      .finally(()=>{if(!cancelled)setLoading(false)});
    return ()=>{cancelled=true};
  },[month,mounted,tick]);
  const filtered = useMemo(()=>rows.filter(t=>[t.category,t.description||"",accounts.find(a=>a.id===t.account_id)?.name||""].join(" ").toLowerCase().includes(search.toLowerCase())),[rows,accounts,search]);
  function update<K extends keyof TransactionInput>(key: K, value: TransactionInput[K]) {setForm(v=>({...v,[key]:value}));}
  function cancel(){setEditingId(null);setForm(blank(dateToday()));setNotice("");}
  function edit(tx: Transaction){setEditingId(tx.id);setForm({kind:tx.kind,amount:tx.amount,category:tx.category,description:tx.description,transaction_date:tx.transaction_date,account_id:tx.account_id});document.getElementById("transaction-editor")?.scrollIntoView({behavior:"smooth",block:"start"});}
  async function submit(event: FormEvent){
    event.preventDefault();setBusy(true);setNotice("");
    try {
      if(editingId !== null){await api.updateTransaction(editingId,form);setNotice("Transaction updated.");}
      else {await api.createTransaction(form);setNotice("Transaction saved.");}
      setEditingId(null);setForm(blank(dateToday()));reload();
    }catch(e){setNotice((e as Error).message)}finally{setBusy(false)}
  }
  async function remove(tx:Transaction){
    if(!window.confirm(`Permanently delete ${tx.category} (${signedUsd(tx.amount,tx.kind==="income")})?`)) return;
    setBusy(true);setNotice("");
    try {await api.deleteTransaction(tx.id);if(editingId===tx.id)cancel();setNotice("Transaction deleted.");reload();}
    catch(e){setNotice((e as Error).message)}finally{setBusy(false)}
  }
  return <div className="page-stack">
    <PageTitle eyebrow="MONEY / TRANSACTIONS" title="Your activity." subtitle="A clear record of what comes in and what goes out." right={<PeriodSelect month={month} onChange={setMonth}/>}/>
    {error && <ErrorBanner message={error} onRetry={reload}/>}
    <Panel title={editingId!==null ? `Edit transaction #${editingId}` : "Add a transaction"} sub="Track income or expenses and assign them to an account if you wish." className="form-panel" action={editingId!==null && <button type="button" className="secondary-button" onClick={cancel}><X size={15}/> Cancel</button>}>
      <form id="transaction-editor" className="transaction-form" onSubmit={submit}>
        <label>Type<select value={form.kind} onChange={e=>update("kind",e.target.value as TransactionKind)}><option value="expense">Expense</option><option value="income">Income</option></select></label>
        <label>Amount (USD)<input required min="0.01" step="0.01" type="number" value={form.amount} onChange={e=>update("amount",e.target.value)} placeholder="0.00"/></label>
        <label>Category<input required maxLength={100} value={form.category} onChange={e=>update("category",e.target.value)} placeholder="Groceries, Salary..."/></label>
        <label>Date<input required type="date" value={form.transaction_date} onChange={e=>update("transaction_date",e.target.value)}/></label>
        <label>Account<select value={form.account_id??""} onChange={e=>update("account_id",e.target.value ? Number(e.target.value):null)}><option value="">Unassigned</option>{accounts.map(a=><option value={a.id} key={a.id}>{a.name}</option>)}</select></label>
        <label className="wide-field">Description (optional)<input maxLength={500} value={form.description||""} onChange={e=>update("description",e.target.value||null)} placeholder="Additional details"/></label>
        <button className="primary-button transaction-submit" type="submit" disabled={busy}>{editingId!==null ? <Check size={17}/> : <Plus size={17}/>} {editingId!==null ? "Update transaction" : "Save transaction"}</button>
      </form>
      {notice && <p role="status" className="notice small-notice">{notice}</p>}
    </Panel>
    <Panel title="Transaction history" sub={`Latest ${rows.length} recorded transactions for ${monthLabel(month)} · Search filters the loaded rows`}
      action={<button className="icon-button bordered" onClick={reload} title="Refresh records" aria-label="Refresh records"><RotateCcw size={16}/></button>}>
      <div className="table-tools"><div className="inline-search"><Search size={17}/><input aria-label="Filter loaded transactions" placeholder="Search category, description or account" value={search} onChange={e=>setSearch(e.target.value)}/></div><span className="muted">{filtered.length} shown</span></div>
      {loading?<Loading/>:!filtered.length ? <Empty text="No matching transactions" sub={month ? "Try another month, clear your search, or add a transaction." : "Create a transaction to get started."}/> :
        <div className="transaction-table-wrap"><table className="transaction-table"><thead><tr><th>Date</th><th>Transaction</th><th>Account</th><th>Type</th><th className="align-right">Amount</th><th className="align-right">Actions</th></tr></thead><tbody>
          {filtered.map(tx=><tr key={tx.id}><td>{shortDate(tx.transaction_date)}</td><td><strong>{tx.category}</strong>{tx.description&&<small>{tx.description}</small>}</td><td>{accounts.find(a=>a.id===tx.account_id)?.name||"Unassigned"}</td><td><span className={`kind-tag ${tx.kind}`}>{tx.kind}</span></td><td className={`align-right row-amount ${tx.kind}`}>{signedUsd(tx.amount,tx.kind==="income")}</td><td className="align-right"><div className="action-buttons"><button type="button" className="icon-button bordered" title="Edit transaction" aria-label={`Edit ${tx.category}`} onClick={()=>edit(tx)}><Edit3 size={16}/></button><button type="button" className="icon-button bordered danger" title="Delete transaction" aria-label={`Delete ${tx.category}`} onClick={()=>remove(tx)} disabled={busy}><Trash2 size={16}/></button></div></td></tr>)}
        </tbody></table></div>}
      <p className="quiet-note">This prototype shows up to 100 transactions per selected period. Data remains stored in PostgreSQL.</p>
    </Panel>
  </div>;
}
