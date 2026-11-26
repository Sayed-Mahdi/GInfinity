"use client";

import {useCallback, useEffect, useMemo, useRef, useState, type FormEvent} from "react";
import {
  ArrowDownLeft, ArrowUpRight, CalendarDays, Check, ChevronRight, CircleHelp,
  Pencil, Plus, Settings2, ShieldCheck, Target, Trash2, X,
} from "lucide-react";
import {goalsApi, type GoalInput, type GoalRecord} from "@/lib/api";
import s from "./goals.module.css";

type Popup = "goal" | "contribution" | "manage" | "guide" | null;
type Movement = "deposit" | "withdrawal";
const emptyGoal = ():GoalInput=>({title:"", target_amount:"", target_date:null, note:null});
const todayLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
};
const dollars = (value:string|number) => {
  const n=Number(value);
  if (!Number.isFinite(n)) return "—";
  return `${n<0?"−":""}$${Math.abs(n).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2})}`;
};
const prettyDate = (date:string|null) => date ? new Date(`${date}T12:00:00`).toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric"}) : null;

export default function GoalsPage(){
  const [goals,setGoals] = useState<GoalRecord[]>([]);
  const [loading,setLoading] = useState(true);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const [popup,setPopup] = useState<Popup>(null);
  const [activeId,setActiveId] = useState<number|null>(null);
  const [filterId,setFilterId] = useState<number|null>(null);
  const [editingId,setEditingId] = useState<number|null>(null);
  const [draft,setDraft] = useState<GoalInput>(emptyGoal);
  const [movement,setMovement] = useState<Movement>("deposit");
  const [amount,setAmount] = useState("");
  const [entryDate,setEntryDate] = useState(todayLocal);
  const [entryNote,setEntryNote] = useState("");
  const [showAllActivity,setShowAllActivity] = useState(false);
  const modal = useRef<HTMLDialogElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result=await goalsApi.list();
      setGoals(result.goals);
    }catch(e){setError((e as Error).message);}
    finally {setLoading(false);}
  },[]);
  useEffect(()=>{void load();},[load]);
  useEffect(()=>{
    const element=modal.current;
    if (!element) return;
    if (popup && !element.open) element.showModal();
    if (!popup && element.open) element.close();
  },[popup]);

  const active=goals.find(g=>g.id===activeId)??null;
  const metrics=useMemo(()=>({
    active:goals.filter(g=>!g.achieved).length,
    saved:goals.reduce((v,g)=>v+Number(g.saved),0),
    remaining:goals.reduce((v,g)=>v+Number(g.remaining),0),
    completed:goals.filter(g=>g.achieved).length,
  }),[goals]);
  const activities=useMemo(()=>goals.flatMap(g=>g.entries.map(entry=>({
    ...entry,goalId:g.id,goalTitle:g.title,
  }))).filter(e=>filterId===null||e.goalId===filterId)
    .sort((a,b)=>b.entry_date.localeCompare(a.entry_date)||b.id-a.id),[goals,filterId]);
  const activity=showAllActivity?activities:activities.slice(0,5);

  function updateGoal(item:GoalRecord){
    setGoals(old=>old.some(x=>x.id===item.id)?old.map(x=>x.id===item.id?item:x):[item,...old]);
  }
  function openNew(){
    setEditingId(null);setDraft(emptyGoal());setError("");setNotice("");setPopup("goal");
  }
  function openEdit(g:GoalRecord){
    setActiveId(g.id);setEditingId(g.id);
    setDraft({title:g.title,target_amount:g.target_amount,target_date:g.target_date,note:g.note});
    setError("");setPopup("goal");
  }
  function openContribution(g:GoalRecord){
    setActiveId(g.id);setMovement("deposit");setAmount("");setEntryDate(todayLocal());setEntryNote("");
    setError("");setPopup("contribution");
  }
  function openManage(g:GoalRecord){setActiveId(g.id);setError("");setPopup("manage");}

  async function saveGoal(e:FormEvent<HTMLFormElement>){
    e.preventDefault();if(busy)return;
    setBusy(true);setError("");setNotice("");
    try{
      const item=editingId===null?await goalsApi.create(draft):await goalsApi.update(editingId,draft);
      updateGoal(item);setPopup(null);setNotice(editingId===null?"Goal created.":"Goal updated.");
    }catch(err){setError((err as Error).message);}
    finally{setBusy(false);}
  }
  async function recordMovement(e:FormEvent<HTMLFormElement>){
    e.preventDefault();if(!active||busy)return;
    setBusy(true);setError("");setNotice("");
    try{
      updateGoal(await goalsApi.entry(active.id,{kind:movement,amount,entry_date:entryDate,note:entryNote.trim()||null}));
      setPopup(null);
      setNotice(movement==="deposit"?"Contribution recorded.":"Withdrawal recorded.");
    }catch(err){setError((err as Error).message);}
    finally{setBusy(false);}
  }
  async function deleteGoal(){
    if(!active||busy)return;
    if(!window.confirm(`Delete “${active.title}” and its contribution history? This cannot be undone. Your bank accounts will not be affected.`))return;
    setBusy(true);setError("");setNotice("");
    try{
      await goalsApi.remove(active.id);
      setGoals(prev=>prev.filter(g=>g.id!==active.id));
      if(filterId===active.id)setFilterId(null);
      setActiveId(null);setPopup(null);setNotice("Goal deleted.");
    }catch(err){setError((err as Error).message);}
    finally{setBusy(false);}
  }

  return <div className={s.page}>
    <header className={s.header}>
      <h1>Goals</h1>
      <button type="button" className={s.primary} onClick={openNew}><Plus size={17}/> New Goal</button>
    </header>
    <div className={s.separator}/>
    {notice&&<div role="status" className={s.success}>{notice}</div>}
    {error&&!popup&&<div role="alert" className={s.error}>{error}</div>}

    <section className={s.stats} aria-label="Savings goal overview">
      <div className={s.stat}><span>Active Goals</span><strong>{metrics.active}</strong><small>Goals in progress</small></div>
      <div className={s.stat}><span>Total Saved</span><strong>{dollars(metrics.saved)}</strong><small>Recorded contributions</small></div>
      <div className={s.stat}><span>Remaining</span><strong>{dollars(metrics.remaining)}</strong><small>Across all goals</small></div>
      <div className={s.stat}><span>Completed</span><strong>{metrics.completed}</strong><small>Targets reached</small></div>
    </section>

    <section className={s.goalsSection} aria-label="Savings goals">
      <div className={s.sectionTitle}><h2>My Savings Goals</h2><span>{loading?"Loading…":`${goals.length} total`}</span></div>
      {loading?<div className={s.empty}>Loading your savings goals…</div>:goals.length===0?
        <div className={s.empty}>
          <Target size={26}/><strong>Start with a savings goal</strong>
          <p>Set a target, then record contributions as you save.</p>
          <button type="button" className={s.secondary} onClick={openNew}><Plus size={15}/> Create your first goal</button>
        </div>:
        <div className={s.cards}>{goals.map(g=>{
          const percent=Math.max(0,Math.min(100,Number(g.progress)||0));
          return <article key={g.id} className={`${s.goalCard} ${filterId===g.id?s.selectedCard:""}`}>
            <button type="button" className={s.cardContent} onClick={()=>{setFilterId(old=>old===g.id?null:g.id);setShowAllActivity(false);}} aria-pressed={filterId===g.id} aria-label={`View activity for ${g.title}`}>
              <div className={s.cardTop}>
                <span className={s.goalIcon}><Target size={19}/></span>
                <span className={s.cardName}><strong>{g.title}</strong><small>{g.target_date?`Due ${prettyDate(g.target_date)}`:"No target date"}</small></span>
                <span className={`${s.percent} ${g.achieved?s.achieved:""}`}>{g.achieved?<Check size={12}/>:null}{percent.toFixed(0)}%</span>
              </div>
              <div className={s.amountLine}><strong>{dollars(g.saved)}</strong><span>of {dollars(g.target_amount)}</span></div>
              <div className={s.progress} role="progressbar" aria-label={`${g.title} progress`} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
                <span style={{width:`${percent}%`}}/>
              </div>
              <div className={s.cardFootnote}><span>{g.achieved?"Goal reached":`${dollars(g.remaining)} remaining`}</span><span>{filterId===g.id?"Showing activity":"View activity"}<ChevronRight size={13}/></span></div>
              {g.recommended_monthly&&!g.achieved&&<div className={s.suggestion}><CalendarDays size={13}/> Approx. {dollars(g.recommended_monthly)}/month to reach your deadline</div>}
            </button>
            <div className={s.cardActions}>
              <button className={s.secondary} type="button" onClick={()=>openContribution(g)}><Plus size={15}/> Add Contribution</button>
              <button className={s.outline} type="button" onClick={()=>openManage(g)}><Settings2 size={15}/> Manage</button>
            </div>
          </article>;
        })}</div>}
    </section>

    <section className={s.activityPanel} aria-label="Goal contribution history">
      <div className={s.activityTop}>
        <div><h2>Recent Activity</h2><p>{filterId===null?"Across all goals":`Showing ${goals.find(g=>g.id===filterId)?.title??"selected goal"}`}</p></div>
        <div className={s.activityTools}>
          {filterId!==null&&<button type="button" className={s.textButton} onClick={()=>{setFilterId(null);setShowAllActivity(false);}}>All goals</button>}
          {activities.length>5&&<button type="button" className={s.textButton} onClick={()=>setShowAllActivity(!showAllActivity)}>{showAllActivity?"Show less":"View all"}<ChevronRight size={15}/></button>}
        </div>
      </div>
      {loading?<div className={s.activityEmpty}>Loading activity…</div>:activities.length===0?<div className={s.activityEmpty}>No contributions recorded {filterId!==null?"for this goal":"yet"}.</div>:
        <div className={`${s.activityList} ${showAllActivity?s.expandedActivity:""}`}>{activity.map(e=><div key={`${e.goalId}-${e.id}`} className={s.activityRow}>
          <span className={s.activityIcon}>{e.kind==="deposit"?<ArrowUpRight size={17}/>:<ArrowDownLeft size={17}/>}</span>
          <div className={s.activityDescription}><strong>{e.kind==="deposit"?"Contribution":"Withdrawal"} to {e.goalTitle}</strong><small>{prettyDate(e.entry_date)}{e.note?` · ${e.note}`:""}</small></div>
          <strong className={e.kind==="deposit"?s.positive:s.negative}>{e.kind==="deposit"?"+":"−"}{dollars(e.amount)}</strong>
        </div>)}</div>}
    </section>

    <div className={s.bottomRow}>
      <p><ShieldCheck size={15}/> Goal savings are planning records only. Recording a contribution does not transfer money or change account balances.</p>
      <button type="button" className={s.textButton} onClick={()=>{setError("");setPopup("guide");}}><CircleHelp size={16}/> Goals Guide</button>
    </div>

    <dialog ref={modal} className={s.dialog} onClose={()=>setPopup(null)} onCancel={e=>{if(busy)e.preventDefault();}} onClick={e=>{if(e.target!==e.currentTarget||busy)return;const box=e.currentTarget.getBoundingClientRect();if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)setPopup(null);}} aria-label={popup==="goal"?(editingId===null?"New goal":"Edit goal"):popup==="contribution"?"Record goal contribution":popup==="manage"?"Manage goal":"Goals guide"}>
      <div className={s.dialogHead}><h2>{popup==="goal"?(editingId===null?"New Goal":"Edit Goal"):popup==="contribution"?"Record Contribution":popup==="manage"?"Manage Goal":"Goals Guide"}</h2><button type="button" className={s.close} onClick={()=>setPopup(null)} disabled={busy} aria-label="Close dialog"><X size={18}/></button></div>
      {error&&<div role="alert" className={s.error}>{error}</div>}
      {popup==="goal"&&<form className={s.form} onSubmit={saveGoal}>
        <label className={s.full}>Goal name<input maxLength={120} required placeholder="Emergency fund" value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})}/></label>
        <label>Target amount ($)<input type="number" min="0.01" step="0.01" required value={draft.target_amount} onChange={e=>setDraft({...draft,target_amount:e.target.value})}/></label>
        <label>Target date (optional)<input type="date" value={draft.target_date??""} onChange={e=>setDraft({...draft,target_date:e.target.value||null})}/></label>
        <label className={s.full}>Note (optional)<textarea rows={3} maxLength={350} placeholder="What are you saving for?" value={draft.note??""} onChange={e=>setDraft({...draft,note:e.target.value||null})}/></label>
        <div className={s.formButtons}><button type="button" className={s.outline} onClick={()=>setPopup(null)}>Cancel</button><button type="submit" className={s.primary} disabled={busy}>{busy?"Saving…":editingId===null?"Create Goal":"Save Changes"}</button></div>
      </form>}
      {popup==="contribution"&&active&&<form className={s.form} onSubmit={recordMovement}>
        <div className={s.dialogIntro}>Record progress toward <strong>{active.title}</strong>. This is a manual planning entry, not a bank transfer.</div>
        <label className={s.full}>Record type<select value={movement} onChange={e=>setMovement(e.target.value as Movement)}><option value="deposit">Contribution</option><option value="withdrawal">Withdrawal</option></select></label>
        <label>Amount ($)<input type="number" min="0.01" max={movement==="withdrawal"?String(active.saved):undefined} step="0.01" required placeholder="100.00" value={amount} onChange={e=>setAmount(e.target.value)}/></label>
        <label>Date<input type="date" required value={entryDate} onChange={e=>setEntryDate(e.target.value)}/></label>
        <label className={s.full}>Note (optional)<input maxLength={250} placeholder="Monthly savings" value={entryNote} onChange={e=>setEntryNote(e.target.value)}/></label>
        <div className={s.formButtons}><button type="button" className={s.outline} onClick={()=>setPopup(null)}>Cancel</button><button type="submit" className={s.primary} disabled={busy}>{busy?"Saving…":movement==="deposit"?"Record Contribution":"Record Withdrawal"}</button></div>
      </form>}
      {popup==="manage"&&active&&<div className={s.manage}>
        <div className={s.dialogIntro}><strong>{active.title}</strong><span>{dollars(active.saved)} saved toward {dollars(active.target_amount)}</span></div>
        <button type="button" className={s.manageAction} onClick={()=>openEdit(active)}><Pencil size={18}/><span><strong>Edit Goal</strong><small>Change its name, target, deadline, or note.</small></span><ChevronRight size={17}/></button>
        <button type="button" className={s.manageAction} onClick={()=>openContribution(active)}><Plus size={18}/><span><strong>Record Contribution or Withdrawal</strong><small>Update your saved progress manually.</small></span><ChevronRight size={17}/></button>
        <button type="button" className={`${s.manageAction} ${s.danger}`} disabled={busy} onClick={()=>void deleteGoal()}><Trash2 size={18}/><span><strong>Delete Goal</strong><small>Permanently delete the goal and its activity.</small></span><ChevronRight size={17}/></button>
      </div>}
      {popup==="guide"&&<div className={s.guide}>
        <p><strong>Total Saved</strong> is the sum of manually recorded contributions minus withdrawals across your goals.</p>
        <p><strong>Remaining</strong> is what you still need to reach each target, combined across goals.</p>
        <p>Goals do not reserve money in bank accounts. Connecting goals to real account balances, transfers, or automated tracking will require a future secure integration.</p>
        <button type="button" className={s.primary} onClick={()=>setPopup(null)}>Got it</button>
      </div>}
    </dialog>
  </div>;
}
