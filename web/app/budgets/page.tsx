"use client";
import {useCallback,useEffect,useState,type FormEvent} from 'react';
import {AlertTriangle,CheckCircle2,Coins,Plus,ShieldCheck,Trash2,X} from 'lucide-react';
import {budgetsApi,type BudgetListing,type BudgetRow} from '@/lib/api';
import styles from '../planning.module.css';

const currentMonth=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;};
const money=(s:string|number)=>'$'+Number(s).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const monthLabel=(s:string)=>new Date(`${s}-01T12:00:00`).toLocaleDateString('en-US',{month:'long',year:'numeric'});

export default function BudgetsPage(){
 const [month,setMonth]=useState(currentMonth);
 const [data,setData]=useState<BudgetListing|null>(null);
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');const [notice,setNotice]=useState('');
 const [editId,setEditId]=useState<number|null>(null);
 const [category,setCategory]=useState('');const [limit,setLimit]=useState('');
 const load=useCallback(async(value:string)=>{setLoading(true);setError('');try{setData(await budgetsApi.list(value));}catch(e){setError((e as Error).message);}finally{setLoading(false);}},[]);
 useEffect(()=>{void load(month);},[month,load]);
 function edit(row:BudgetRow){setEditId(row.id);setCategory(row.category);setLimit(row.limit_amount);setError('');}
 function reset(){setEditId(null);setCategory('');setLimit('');}
 async function save(e:FormEvent){e.preventDefault();setBusy(true);setError('');setNotice('');try{
   const next=editId!==null?await budgetsApi.update(editId,{category,limit_amount:limit}):await budgetsApi.create({month,category,limit_amount:limit});
   setData(next);setNotice(editId!==null?'Budget updated.':'Budget created.');reset();
 }catch(ex){setError((ex as Error).message);}finally{setBusy(false);}}
 async function remove(row:BudgetRow){if(!window.confirm(`Delete the ${row.category} budget for ${monthLabel(month)}? Your transactions will not be deleted.`))return;
 setBusy(true);setError('');try{setData(await budgetsApi.remove(row.id));if(editId===row.id)reset();setNotice('Budget removed.');}catch(ex){setError((ex as Error).message);}finally{setBusy(false);}}
 const rows=data?.budgets??[];
 return <div className={styles.page}>
  <header className={styles.top}><div><div className={styles.headingSmall}>GINFINITY / PLANNING</div><h1>Budgets<span>.</span></h1><p>Every dollar, a little more intentional.</p></div>
   <div className={styles.actions}><input className={styles.month} aria-label="Budget month" type="month" value={month} onChange={e=>setMonth(e.target.value||currentMonth())}/><button type="button" className={styles.softButton} onClick={()=>void load(month)}>Refresh</button></div></header>
  {error&&<div className={styles.alert} role="alert">{error}</div>}{notice&&<div className={styles.success} role="status">{notice}</div>}
  <section className={styles.metrics} aria-label="Monthly budget totals">
    <div><span>Total allocated</span><strong>{money(data?.total_allocated||0)}</strong><small>{monthLabel(month)}</small></div>
    <div><span>Budgeted spending</span><strong>{money(data?.budgeted_spending||0)}</strong><small>Posted transactions only</small></div>
    <div><span>Available to spend</span><strong className={Number(data?.remaining||0)<0?styles.over:undefined}>{money(data?.remaining||0)}</strong><small>Against category limits</small></div>
    <div><span>Needs attention</span><strong>{data?.alerts??0}</strong><small>{money(data?.unbudgeted_spending||0)} outside budgets</small></div>
  </section>
  <div className={styles.split}>
   <section className={styles.panel}><div className={styles.panelTitle}><h2>Category budgets</h2><span>{rows.length} active · {monthLabel(month)}</span></div>
   {loading?<div className={styles.empty}>Loading your budgets…</div>:rows.length===0?<div className={styles.empty}><strong>No budgets yet</strong>Create your first monthly category limit using the form.</div>:
     <div className={styles.rows}>{rows.map(row=><div className={styles.item} key={row.id}>
       <div className={styles.itemLeft}><div className={styles.toolbar}><strong>{row.category}</strong><span className={styles.tag} data-state={row.status}>{row.status==='over'?'Over budget':row.status==='warning'?'Near limit':'On track'}</span></div>
       <div className={styles.bar}><div className={styles.fill} style={{width:`${Math.min(100,Math.max(0,Number(row.utilization)))}%`}}/></div>
       <small>{money(row.spent)} spent · {money(row.remaining)} remaining</small></div>
       <div className={styles.itemRight}><strong>{money(row.limit_amount)}</strong><div className={styles.actions}><button className={styles.tinyButton} type="button" disabled={busy} onClick={()=>edit(row)}>Edit</button><button className={styles.tinyButton} type="button" aria-label={`Delete ${row.category} budget`} disabled={busy} onClick={()=>void remove(row)}><Trash2 size={12}/></button></div></div>
     </div>)}</div>}
   </section>
   <section className={styles.panel}><div className={styles.panelTitle}><h2>{editId!==null?'Edit budget':'New category budget'}</h2><span><Coins size={15}/></span></div>
    <form className={styles.form} onSubmit={save}>
      <label className={styles.wide}>Category<input list="ginfinity-budget-categories" maxLength={100} required placeholder="Groceries" value={category} onChange={e=>setCategory(e.target.value)}/></label>
      <datalist id="ginfinity-budget-categories">{(data?.categories_used??[]).map(row=><option value={row.category} key={row.category}/>)}</datalist>
      <label className={styles.wide}>Monthly spending limit ($)<input type="number" min="0.01" max="9999999999999999" step="0.01" required value={limit} onChange={e=>setLimit(e.target.value)} placeholder="400.00"/></label>
      <div className={styles.formActions}>{editId!==null&&<button className={styles.softButton} type="button" onClick={reset}><X size={13}/> Cancel</button>}<button className={styles.button} disabled={busy||!month} type="submit"><Plus size={14}/>{busy?'Saving…':editId!==null?'Save changes':'Create budget'}</button></div>
    </form>
    <p className={styles.hint} style={{marginTop:14}}><ShieldCheck size={14}/>Budgets track expenses by category and month. G Split, receipts, and reimbursements are excluded unless you've posted a corresponding expense in Transactions.</p>
    {Number(data?.total_expenses||0)>0&&<div className={styles.mutedLine} style={{marginTop:15}}>All posted expenses this month: {money(data?.total_expenses||0)}</div>}
    {Number(data?.alerts||0)>0&&<p className={styles.hint} style={{marginTop:12}}><AlertTriangle size={14}/>Categories at 80% or more of their limits are flagged. No automatic notifications are sent.</p>}
    {Number(data?.alerts||0)===0&&rows.length>0&&<p className={styles.hint} style={{marginTop:12}}><CheckCircle2 size={14}/>All configured category budgets are currently below the warning threshold.</p>}
   </section>
  </div>
 </div>;
}
