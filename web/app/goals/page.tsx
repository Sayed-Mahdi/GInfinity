"use client";
import {useCallback,useEffect,useState,type FormEvent} from 'react';
import {ArrowDown,ArrowUp,Plus,ShieldCheck,Target,Trash2,X} from 'lucide-react';
import {goalsApi,type GoalInput,type GoalRecord} from '@/lib/api';
import styles from '../planning.module.css';
const cash=(s:string|number)=>'$'+Number(s).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const localDate=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
const empty=():GoalInput=>({title:'',target_amount:'',target_date:null,note:null});
export default function GoalsPage(){
 const [goals,setGoals]=useState<GoalRecord[]>([]);const [selectedId,setSelectedId]=useState<number|null>(null);
 const [loading,setLoading]=useState(true);const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');const [notice,setNotice]=useState('');
 const [editor,setEditor]=useState(false);const [editing,setEditing]=useState<number|null>(null);const [draft,setDraft]=useState<GoalInput>(empty);
 const [mode,setMode]=useState<'deposit'|'withdrawal'>('deposit');const [amount,setAmount]=useState('');const [entryDate,setEntryDate]=useState(localDate);const [entryNote,setEntryNote]=useState('');
 const selected=goals.find(g=>g.id===selectedId)??null;
 const load=useCallback(async()=>{setLoading(true);try{const result=await goalsApi.list();setGoals(result.goals);setSelectedId(old=>old!==null&&result.goals.some(g=>g.id===old)?old:(result.goals[0]?.id??null));}catch(e){setError((e as Error).message);}finally{setLoading(false);}},[]);
 useEffect(()=>{void load();},[load]);
 const replace=(g:GoalRecord)=>{setGoals(old=>old.some(x=>x.id===g.id)?old.map(x=>x.id===g.id?g:x):[g,...old]);setSelectedId(g.id);};
 function openNew(){setEditing(null);setDraft(empty());setEditor(true);setError('');}
 function openEdit(g:GoalRecord){setEditing(g.id);setDraft({title:g.title,target_amount:g.target_amount,target_date:g.target_date,note:g.note});setEditor(true);setError('');}
 async function save(e:FormEvent){e.preventDefault();setBusy(true);setError('');setNotice('');try{const item=editing!==null?await goalsApi.update(editing,draft):await goalsApi.create(draft);replace(item);setEditor(false);setNotice('Goal saved.');}catch(ex){setError((ex as Error).message);}finally{setBusy(false);}}
 async function addEntry(e:FormEvent){e.preventDefault();if(!selected)return;setBusy(true);setError('');setNotice('');try{replace(await goalsApi.entry(selected.id,{kind:mode,amount,entry_date:entryDate,note:entryNote.trim()||null}));setAmount('');setEntryNote('');setNotice(mode==='deposit'?'Contribution recorded.':'Withdrawal recorded.');}catch(ex){setError((ex as Error).message);}finally{setBusy(false);}}
 async function remove(){if(!selected||!window.confirm(`Delete ${selected.title} and its planning contributions? This will not affect bank transactions.`))return;setBusy(true);setError('');try{await goalsApi.remove(selected.id);setSelectedId(null);await load();setNotice('Goal deleted.');}catch(ex){setError((ex as Error).message);}finally{setBusy(false);}}
 const totalTarget=goals.reduce((sum,g)=>sum+Number(g.target_amount),0);const totalSaved=goals.reduce((sum,g)=>sum+Number(g.saved),0);
 return <div className={styles.page}>
   <header className={styles.top}><div><div className={styles.headingSmall}>GINFINITY / PLANNING</div><h1>Goals<span>.</span></h1><p>Make space for what matters next.</p></div><button className={styles.button} onClick={openNew} type="button"><Plus size={15}/> New goal</button></header>
   {error&&<div className={styles.alert} role="alert">{error}</div>}{notice&&<div className={styles.success} role="status">{notice}</div>}
   <section className={styles.metrics}><div><span>My goals</span><strong>{goals.length}</strong><small>Active and achieved</small></div><div><span>Saved toward goals</span><strong>{cash(totalSaved)}</strong><small>Manual contributions</small></div><div><span>Target total</span><strong>{cash(totalTarget)}</strong><small>Across all goals</small></div><div><span>Achieved</span><strong>{goals.filter(g=>g.achieved).length}</strong><small>Targets reached</small></div></section>
   <div className={styles.split}>
     <section className={styles.panel}><div className={styles.panelTitle}><h2>My savings goals</h2><span><Target size={15}/></span></div>
      {loading?<div className={styles.empty}>Loading goals…</div>:goals.length===0?<div className={styles.empty}><strong>Start with one goal</strong>Create an emergency fund, vacation goal, or something personal.</div>:
       <div className={styles.rows}>{goals.map(g=><button type="button" key={g.id} onClick={()=>setSelectedId(g.id)} className={styles.assetLine} aria-pressed={selectedId===g.id}>
         <div className={styles.itemLeft}><strong>{g.title}</strong><small>{cash(g.saved)} of {cash(g.target_amount)} {g.target_date?`· Due ${g.target_date}`:''}</small><div className={styles.bar}><div className={styles.fill} style={{width:`${Math.min(100,Number(g.progress))}%`}}/></div></div>
         <span className={styles.tag} data-state={g.achieved?'achieved':''}>{Number(g.progress).toFixed(0)}%</span>
       </button>)}</div>}
     </section>
     <section className={styles.panel}>{selected?<>
       <div className={styles.panelTitle}><h2>{selected.title}</h2><span className={styles.tag} data-state={selected.achieved?'achieved':''}>{selected.achieved?'Achieved':'In progress'}</span></div>
       <div className={styles.metrics} style={{gridTemplateColumns:'repeat(2,minmax(0,1fr))'}}><div><span>Recorded savings</span><strong>{cash(selected.saved)}</strong></div><div><span>Still needed</span><strong>{cash(selected.remaining)}</strong></div></div>
       {selected.recommended_monthly&&<div className={styles.mutedLine} style={{marginTop:10}}>To reach your target by {selected.target_date}, aim for approximately {cash(selected.recommended_monthly)} each month.</div>}
       <div className={styles.actions} style={{margin:'12px 0'}}><button className={styles.tinyButton} type="button" onClick={()=>openEdit(selected)}>Edit goal</button><button className={styles.tinyButton} type="button" disabled={busy} onClick={()=>void remove()}><Trash2 size={12}/> Delete</button></div>
       <form onSubmit={addEntry} className={styles.form}>
        <label>Record<select value={mode} onChange={e=>setMode(e.target.value as 'deposit'|'withdrawal')}><option value="deposit">Contribution</option><option value="withdrawal">Withdrawal</option></select></label>
        <label>Amount ($)<input type="number" value={amount} onChange={e=>setAmount(e.target.value)} min="0.01" step="0.01" required placeholder="100.00"/></label>
        <label>Date<input type="date" required value={entryDate} onChange={e=>setEntryDate(e.target.value)}/></label>
        <label>Note (optional)<input value={entryNote} maxLength={250} onChange={e=>setEntryNote(e.target.value)} placeholder="Monthly contribution"/></label>
        <div className={styles.formActions}><button type="submit" className={styles.button} disabled={busy}>{mode==='deposit'?<ArrowUp size={13}/>:<ArrowDown size={13}/>} {busy?'Saving…':'Record '+(mode==='deposit'?'contribution':'withdrawal')}</button></div>
       </form>
       <div className={styles.panelTitle} style={{marginTop:21}}><h2>Activity</h2><span>{selected.entries.length} recent</span></div>
       <div className={styles.rows} style={{maxHeight:175}}>{selected.entries.length?selected.entries.map(e=><div className={styles.item} key={e.id}><div className={styles.itemLeft}><strong>{e.kind==='deposit'?'Contribution':'Withdrawal'}</strong><small>{e.entry_date} {e.note?`· ${e.note}`:''}</small></div><div className={styles.itemRight}><strong className={e.kind==='withdrawal'?styles.over:styles.positive}>{e.kind==='deposit'?'+':'−'}{cash(e.amount)}</strong></div></div>):<div className={styles.empty}>No activity yet.</div>}</div>
     </>:<div className={styles.empty}><strong>Select a goal</strong>Choose a goal to see its progress and record contributions.</div>}</section>
   </div>
   <p className={styles.hint}><ShieldCheck size={14}/>Goal contributions are planning-only records. They do not move money or change your linked accounts; manually update actual account transactions separately.</p>
   {editor&&<div className={styles.overlay} role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setEditor(false);}}><div className={styles.modal} role="dialog" aria-modal="true" aria-label={editing!==null?'Edit savings goal':'New savings goal'}>
      <div className={styles.modalHead}><h2>{editing!==null?'Edit goal':'New goal'}</h2><button type="button" className={styles.softButton} onClick={()=>setEditor(false)} aria-label="Close"><X size={16}/></button></div>
      <form className={styles.form} onSubmit={save}><label className={styles.wide}>Goal name<input required maxLength={120} placeholder="Emergency fund" value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})}/></label>
      <label>Target amount ($)<input required type="number" min="0.01" step="0.01" value={draft.target_amount} onChange={e=>setDraft({...draft,target_amount:e.target.value})}/></label>
      <label>Target date (optional)<input type="date" value={draft.target_date||''} onChange={e=>setDraft({...draft,target_date:e.target.value||null})}/></label>
      <label className={styles.wide}>Note (optional)<textarea rows={2} maxLength={350} value={draft.note||''} onChange={e=>setDraft({...draft,note:e.target.value||null})}/></label>
      <div className={styles.formActions}><button className={styles.softButton} type="button" onClick={()=>setEditor(false)}>Cancel</button><button type="submit" disabled={busy} className={styles.button}>{busy?'Saving…':'Save goal'}</button></div></form>
   </div></div>}
 </div>;
}
