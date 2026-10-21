"use client";

import Link from "next/link";
import {useCallback, useEffect, useMemo, useState, type FormEvent} from "react";
import {
  ArrowLeft, ArrowUpRight, Check, CircleDollarSign, Clock3, FileText, HandCoins,
  History, LoaderCircle, Paperclip, Pencil, Plus, Search, ShieldCheck, Trash2,
  Upload, Wallet, X,
} from "lucide-react";
import {
  api, reimbursementsApi, vaultApi, fetchSmartReceiptFile, fetchVaultDocumentFile,
  type ReimbursementClaim, type ReimbursementInput, type ReimbursementDirection,
  type ReimbursementListing, type ReimbursementWorkflow, type SavedReceipt,
  type VaultEntry, type SplitGroupSummary, type SplitExpense,
} from "@/lib/api";
import styles from "./reimbursements.module.css";

type Filter = 'all' | 'open' | 'paid' | 'closed';
type SplitOption = {id: number; label: string};
const dateToday = () => {
  const day = new Date();
  return `${day.getFullYear()}-${String(day.getMonth()+1).padStart(2,'0')}-${String(day.getDate()).padStart(2,'0')}`;
};
const currency = (x:string | number) => '$' + Number(x).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const readableDate = (value:string) => {
  const [year,month,day] = value.split('-').map(Number);
  return year && month && day ? new Date(Date.UTC(year,month-1,day)).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}) : value;
};
const emptyDraft = ():ReimbursementInput => ({
  title:'',counterparty:'',counterparty_type:'person', direction:'incoming',amount:'',
  expense_date:dateToday(),due_date:null,workflow:'draft',note:null,
  receipt_id:null,vault_document_id:null,split_expense_id:null,
});
const statusName: Record<string,string> = {draft:'Draft',submitted:'Submitted',approved:'Approved',
  denied:'Denied',cancelled:'Cancelled',partial:'Partially paid',paid:'Paid in full'};

export default function ReimbursementsPage() {
  const [data,setData] = useState<ReimbursementListing | null>(null);
  const [activeId,setActiveId] = useState<number|null>(null);
  const [detail,setDetail] = useState<ReimbursementClaim|null>(null);
  const [loading,setLoading] = useState(true);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  const [search,setSearch] = useState('');
  const [filter,setFilter] = useState<Filter>('all');
  const [editor,setEditor] = useState(false);
  const [editingId,setEditingId] = useState<number|null>(null);
  const [revision,setRevision] = useState(1);
  const [draft,setDraft] = useState<ReimbursementInput>(emptyDraft);
  const [receipts,setReceipts] = useState<SavedReceipt[]>([]);
  const [vaultFiles,setVaultFiles] = useState<VaultEntry[]>([]);
  const [splitOptions,setSplitOptions] = useState<SplitOption[]>([]);
  const [evidenceMode,setEvidenceMode] = useState<'none'|'receipt'|'document'|'split'>('none');
  const [uploadFile,setUploadFile] = useState<File|null>(null);
  const [uploading,setUploading] = useState(false);
  const [paymentOpen,setPaymentOpen] = useState(false);
  const [paymentAmount,setPaymentAmount] = useState('');
  const [paymentDate,setPaymentDate] = useState(dateToday());
  const [paymentNote,setPaymentNote] = useState('');
  const [preview,setPreview] = useState('');
  const [previewType,setPreviewType] = useState('');
  const [previewBusy,setPreviewBusy] = useState(false);

  const refresh = useCallback(async () => {
    const listing = await reimbursementsApi.list();
    setData(listing);
    return listing;
  }, []);

  useEffect(() => {
    let alive = true;
    void refresh().then(listing=>{
      if (alive) setActiveId(id => id ?? listing.claims[0]?.id ?? null);
    }).catch((e:Error)=>{if(alive)setError(e.message);})
      .finally(()=>{if(alive)setLoading(false);});
    return () => {alive=false;};
  }, [refresh]);

  useEffect(()=>{
    if (activeId===null) {setDetail(null);return;}
    let live=true;
    void reimbursementsApi.detail(activeId).then(row=>{if(live)setDetail(row);})
      .catch((e:Error)=>{if(live)setError(e.message);});
    return ()=>{live=false;};
  },[activeId]);

  const active = detail?.id===activeId ? detail : data?.claims.find(c=>c.id===activeId) ?? null;
  const filtered = useMemo(()=> (data?.claims||[]).filter(r=>{
    const needle=search.trim().toLowerCase();
    if (needle && !(r.title+' '+r.counterparty+' '+(r.note||'')).toLowerCase().includes(needle)) return false;
    if(filter==='open') return !['paid','denied','cancelled'].includes(r.status);
    if(filter==='paid') return r.status==='paid';
    if(filter==='closed') return ['denied','cancelled'].includes(r.status);
    return true;
  }),[data,search,filter]);

  const loadEvidence = useCallback(async ()=>{
    const [r,v,g] = await Promise.all([
      api.listSmartReceipts(),vaultApi.list({}),api.splitGroups(),
    ]);
    setReceipts(r);setVaultFiles(v.entries.filter(entry=>entry.kind==='document'));
    const groups = (g as SplitGroupSummary[]).slice(0,20);
    const results = await Promise.all(groups.map(async group=>{
      try {const response=await api.splitGroup(group.id);
        return response.expenses.map((row:SplitExpense)=>({id:row.id,label:`${group.name} · ${row.title} (${currency(row.amount)})`}));}
      catch {return [] as SplitOption[];}
    }));
    setSplitOptions(results.flat().slice(0,250));
  },[]);

  function openCreate(){
    setEditingId(null);setRevision(1);setDraft(emptyDraft());setEvidenceMode('none');
    setUploadFile(null);setError('');setEditor(true);void loadEvidence().catch(e=>setError((e as Error).message));
  }
  function openEdit(claim:ReimbursementClaim){
    setEditingId(claim.id);setRevision(claim.revision);
    setDraft({title:claim.title,counterparty:claim.counterparty,counterparty_type:claim.counterparty_type,
      direction:claim.direction,amount:claim.amount,expense_date:claim.expense_date,
      due_date:claim.due_date,workflow:claim.workflow,note:claim.note,
      receipt_id:claim.receipt_id,vault_document_id:claim.vault_document_id,split_expense_id:claim.split_expense_id});
    setEvidenceMode(claim.receipt_id?'receipt':claim.vault_document_id?'document':claim.split_expense_id?'split':'none');
    setUploadFile(null);setError('');setEditor(true);void loadEvidence().catch(e=>setError((e as Error).message));
  }

  function chooseEvidence(mode:'none'|'receipt'|'document'|'split'){
    setEvidenceMode(mode);
    setDraft(d=>({...d,receipt_id:null,vault_document_id:null,split_expense_id:null}));
  }

  async function uploadToVault(){
    if(!uploadFile) return;
    setUploading(true);setError('');
    try{
      const form = new FormData(); form.append('file',uploadFile);
      form.append('title',(draft.title.trim() || uploadFile.name).slice(0,140));
      form.append('folder','Reimbursements');
      const entry = await vaultApi.uploadDocument(form);
      setVaultFiles(previous=>[entry,...previous]);
      setDraft(d=>({...d,receipt_id:null,vault_document_id:entry.id,split_expense_id:null}));
      setEvidenceMode('document');setUploadFile(null);
      setNotice('Evidence saved privately in Receipt Vault and selected for this claim.');
    }catch(e){setError((e as Error).message);}finally{setUploading(false);}
  }

  async function save(e:FormEvent){
    e.preventDefault();setBusy(true);setError('');setNotice('');
    try{
      const payload:ReimbursementInput={...draft,
        title:draft.title.trim(),counterparty:draft.counterparty.trim(),
        note:draft.note?.trim()||null,due_date:draft.due_date||null,
      };
      const result=editingId===null? await reimbursementsApi.create(payload)
        :await reimbursementsApi.update(editingId,{...payload,revision});
      setEditor(false);await refresh();setActiveId(result.id);setDetail(result);
      setNotice(editingId===null?'Reimbursement created.':'Changes saved in the activity history.');
    }catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }

  async function recordPayment(e:FormEvent){
    e.preventDefault();if(!active)return;
    setBusy(true);setError('');
    try{
      const result=await reimbursementsApi.record(active.id,{amount:paymentAmount,paid_on:paymentDate,note:paymentNote.trim()||null});
      setDetail(result);await refresh();setPaymentOpen(false);setPaymentAmount('');setPaymentNote('');
      setNotice('Repayment recorded; no bank transaction was created.');
    }catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }

  async function undoPayment(paymentId:number){
    if(!active || !window.confirm('Undo this recorded repayment?'))return;
    setBusy(true);setError('');
    try{const result=await reimbursementsApi.undo(active.id,paymentId);
      setDetail(result);await refresh();setNotice('Repayment undone.');}
    catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }

  async function deleteClaim(){
    if(!active || !window.confirm('Permanently delete this claim? Claims with repayments must have their payments undone first.'))return;
    setBusy(true);setError('');
    try{await reimbursementsApi.delete(active.id);const updated=await refresh();
      setActiveId(updated.claims[0]?.id??null);setDetail(null);setNotice('Claim deleted.');}
    catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }

  async function viewEvidence(){
    if(!active || (!active.receipt_id && !active.vault_document_id))return;
    setPreviewBusy(true);setError('');
    try{
      const blob=active.receipt_id ? await fetchSmartReceiptFile(active.receipt_id)
        : await fetchVaultDocumentFile(active.vault_document_id!);
      const url=URL.createObjectURL(blob);
      if(preview) URL.revokeObjectURL(preview);
      setPreviewType(blob.type);setPreview(url);
    }catch(e){setError((e as Error).message);}finally{setPreviewBusy(false);}
  }
  useEffect(()=>()=>{if(preview)URL.revokeObjectURL(preview);},[preview]);

  return <main className={styles.page}>
    <header className={styles.header}>
      <div><Link className={styles.back} href="/g-suite"><ArrowLeft size={14}/> G Suite</Link>
        <h1>Reimbursements<span>.</span></h1>
        <p>One place for claims, partial repayments, and money owed. Your ledger stays untouched.</p>
      </div>
      <button className={styles.primary} onClick={openCreate}><Plus size={15}/> New claim</button>
    </header>
    <section className={styles.metrics} aria-label="Reimbursement summary">
      <div><HandCoins size={19}/><span>Owed to you</span><strong>{currency(data?.summary.owed_to_you??'0')}</strong></div>
      <div><Wallet size={19}/><span>You owe</span><strong>{currency(data?.summary.you_owe??'0')}</strong></div>
      <div><CircleDollarSign size={19}/><span>Received (tracked)</span><strong>{currency(data?.summary.received??'0')}</strong></div>
      <div><FileText size={19}/><span>Claims</span><strong>{data?.summary.total_claims??0}</strong></div>
    </section>
    {error&&<div className={styles.error} role="alert"><span>{error}</span><button onClick={()=>setError('')} aria-label="Dismiss error"><X size={15}/></button></div>}
    {notice&&<div className={styles.notice} role="status"><span>{notice}</span><button onClick={()=>setNotice('')} aria-label="Dismiss message"><X size={15}/></button></div>}
    <div className={styles.toolbar}>
      <div className={styles.search}><Search size={15}/><input aria-label="Search claims" placeholder="Search claims or people" value={search} onChange={e=>setSearch(e.target.value)}/></div>
      <div className={styles.tabs}>{(['all','open','paid','closed'] as Filter[]).map(tab=><button key={tab} aria-pressed={filter===tab} onClick={()=>setFilter(tab)}>{tab[0].toUpperCase()+tab.slice(1)}</button>)}</div>
    </div>
    <div className={styles.workspace}>
      <section className={styles.list} aria-label="Reimbursement claims">
        <div className={styles.panelTitle}><strong>Your claims</strong><span>{filtered.length}{data?.has_more?'+':''} shown</span></div>
        <div className={styles.rows}>
          {loading?<div className={styles.empty}><LoaderCircle className={styles.spin} size={20}/> Loading claims…</div>
            :filtered.length===0?<div className={styles.empty}><HandCoins size={25}/><strong>No claims yet</strong><span>Add a reimbursement to start tracking repayments.</span></div>
            :filtered.map(row=><button key={row.id} className={`${styles.claimRow} ${activeId===row.id?styles.selected:''}`} onClick={()=>{setActiveId(row.id);setDetail(null);setPreview('');}}>
              <div className={styles.rowTop}><strong>{row.title}</strong><b>{currency(row.outstanding)}</b></div>
              <div className={styles.rowBottom}><span>{row.counterparty} · {readableDate(row.expense_date)}</span><span className={styles.status} data-status={row.status}>{statusName[row.status]}</span></div>
              <div className={styles.progress}><div style={{width:`${Math.min(100,100*Number(row.paid)/Number(row.amount))}%`}}/></div>
            </button>)}
        </div>
      </section>
      <section className={styles.detail} aria-label="Selected claim">
        {!active?<div className={styles.empty}><FileText size={27}/><strong>Select a reimbursement</strong><span>Track claims and record repayments here.</span></div>
          :<>
            <div className={styles.detailHeader}>
              <div><small>{active.direction==='incoming'?'MONEY OWED TO YOU':'MONEY YOU OWE'}</small><h2>{active.title}</h2><p>{active.counterparty} · {active.counterparty_type}</p></div>
              <div className={styles.detailActions}><button aria-label="Edit claim" title="Edit claim" onClick={()=>openEdit(active)}><Pencil size={16}/></button><button aria-label="Delete claim" title="Delete claim" disabled={busy} onClick={()=>void deleteClaim()}><Trash2 size={16}/></button></div>
            </div>
            <div className={styles.moneyDetail}>
              <div><span>Claim amount</span><strong>{currency(active.amount)}</strong></div>
              <div><span>Repaid</span><strong>{currency(active.paid)}</strong></div>
              <div><span>Remaining</span><strong>{currency(active.outstanding)}</strong></div>
            </div>
            <div className={styles.pillRow}><span className={styles.status} data-status={active.status}>{statusName[active.status]}</span><span><Clock3 size={13}/> {readableDate(active.expense_date)}</span>{active.due_date&&<span>Due {readableDate(active.due_date)}</span>}</div>
            {active.note&&<p className={styles.note}>{active.note}</p>}
            {(active.receipt_id||active.vault_document_id||active.split_expense_id)&&<div className={styles.evidence}>
              <Paperclip size={15}/> <strong>Supporting evidence</strong>
              {active.split_expense_id?<Link href="/g-suite/split">Open G Split <ArrowUpRight size={13}/></Link>
                :<button disabled={previewBusy} onClick={()=>void viewEvidence()}>{previewBusy?'Loading…':'View attached file'} <ArrowUpRight size={13}/></button>}
            </div>}
            <div className={styles.sectionHeader}><strong>Repayments</strong><button className={styles.secondary} disabled={Number(active.outstanding)<=0||['denied','cancelled'].includes(active.workflow)} onClick={()=>{setPaymentAmount(active.outstanding);setPaymentDate(dateToday());setPaymentOpen(true);}}>+ Record repayment</button></div>
            <div className={styles.paymentList}>
              {active.payments.length===0?<p className={styles.muted}>No repayments recorded yet.</p>
                :active.payments.map(item=><div key={item.id} className={styles.paymentRow}><div><strong>{currency(item.amount)}</strong><span>{readableDate(item.paid_on)} {item.note?'· '+item.note:''}</span></div><button disabled={busy} onClick={()=>void undoPayment(item.id)} title="Undo payment">Undo</button></div>)}
            </div>
            <div className={styles.sectionHeader}><strong><History size={14}/> Activity</strong></div>
            <div className={styles.activity}>
              {(active.activity||[]).length===0?<p className={styles.muted}>Select a claim to see its activity.</p>
                :active.activity.map(item=><div key={item.id}><span>{item.description}</span><small>{new Date(item.at).toLocaleString()}</small></div>)}
            </div>
          </>}
      </section>
    </div>
    <p className={styles.privacy}><ShieldCheck size={14}/> Private tracking only. Recording a reimbursement never creates a transaction, moves money, or updates a Split Bills settlement.</p>

    {editor&&<div className={styles.overlay} role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget&&!busy&&!uploading)setEditor(false);}}>
      <form className={styles.dialog} onSubmit={e=>void save(e)} aria-label={editingId?'Edit reimbursement':'New reimbursement'}>
        <div className={styles.dialogHeader}><div><small>G SUITE / REIMBURSEMENTS</small><h2>{editingId?'Edit claim':'New reimbursement'}</h2></div><button type="button" onClick={()=>setEditor(false)} aria-label="Close"><X size={17}/></button></div>
        <div className={styles.formGrid}>
          <label className={styles.full}>Title<input required minLength={2} maxLength={160} value={draft.title} onChange={e=>setDraft(d=>({...d,title:e.target.value}))} placeholder="Taxi to airport, work expenses…"/></label>
          <label>Person or organization<input required minLength={2} maxLength={120} value={draft.counterparty} onChange={e=>setDraft(d=>({...d,counterparty:e.target.value}))} placeholder="Friend or employer"/></label>
          <label>Counterparty type<select value={draft.counterparty_type} onChange={e=>setDraft(d=>({...d,counterparty_type:e.target.value as ReimbursementInput['counterparty_type']}))}><option value="person">Person</option><option value="employer">Employer</option><option value="insurance">Insurance</option><option value="other">Other</option></select></label>
          <label>Direction<select value={draft.direction} onChange={e=>setDraft(d=>({...d,direction:e.target.value as ReimbursementDirection}))}><option value="incoming">Someone owes me</option><option value="outgoing">I owe someone</option></select></label>
          <label>Amount ($)<input required inputMode="decimal" type="number" min="0.01" max="9999999999999999" step="0.01" value={draft.amount} onChange={e=>setDraft(d=>({...d,amount:e.target.value}))}/></label>
          <label>Expense date<input type="date" required value={draft.expense_date} onChange={e=>setDraft(d=>({...d,expense_date:e.target.value}))}/></label>
          <label>Due date (optional)<input type="date" value={draft.due_date||''} onChange={e=>setDraft(d=>({...d,due_date:e.target.value||null}))}/></label>
          <label>Claim status<select value={draft.workflow} onChange={e=>setDraft(d=>({...d,workflow:e.target.value as ReimbursementWorkflow}))}><option value="draft">Draft</option><option value="submitted">Submitted</option><option value="approved">Approved</option><option value="denied">Denied</option><option value="cancelled">Cancelled</option></select></label>
          <label className={styles.full}>Notes<textarea rows={2} maxLength={500} value={draft.note??''} onChange={e=>setDraft(d=>({...d,note:e.target.value||null}))} placeholder="Optional details"/></label>
        </div>
        <div className={styles.evidenceHeading}>Supporting evidence <span>Optional · linked privately</span></div>
        <div className={styles.evidenceTabs}>{(['none','receipt','document','split'] as const).map(mode=><button type="button" key={mode} aria-pressed={evidenceMode===mode} onClick={()=>chooseEvidence(mode)}>{mode==='none'?'None':mode==='receipt'?'Smart Receipt':mode==='document'?'Receipt Vault':'G Split'}</button>)}</div>
        {evidenceMode==='receipt'&&<label className={styles.wide}>Saved Smart Receipt<select value={draft.receipt_id??''} onChange={e=>setDraft(d=>({...d,receipt_id:e.target.value?Number(e.target.value):null}))}><option value="">Choose receipt</option>{receipts.map(r=><option value={r.id} key={r.id}>{r.merchant} · {readableDate(r.purchase_date)} · {currency(r.total)}</option>)}</select></label>}
        {evidenceMode==='document'&&<div className={styles.attachment}><label className={styles.wide}>Document from Vault<select value={draft.vault_document_id??''} onChange={e=>setDraft(d=>({...d,vault_document_id:e.target.value?Number(e.target.value):null}))}><option value="">Choose document</option>{vaultFiles.map(r=><option key={r.id} value={r.id}>{r.title}</option>)}</select></label>
          <div className={styles.uploadRow}><label><Upload size={15}/> Upload new proof<input type="file" accept=".jpg,.jpeg,.png,.webp,.pdf" onChange={e=>setUploadFile(e.target.files?.[0]??null)}/></label>{uploadFile&&<button type="button" className={styles.secondary} disabled={uploading} onClick={()=>void uploadToVault()}>{uploading?'Uploading…':'Save to Vault & attach'}</button>}</div>
          <small>Images/PDF up to 5 MB. Uploaded files remain private to your account.</small>
        </div>}
        {evidenceMode==='split'&&<label className={styles.wide}>Accessible group expense<select value={draft.split_expense_id??''} onChange={e=>setDraft(d=>({...d,split_expense_id:e.target.value?Number(e.target.value):null}))}><option value="">Choose G Split expense</option>{splitOptions.map(r=><option key={r.id} value={r.id}>{r.label}</option>)}</select></label>}
        <div className={styles.dialogActions}><button type="button" className={styles.secondary} onClick={()=>setEditor(false)}>Cancel</button><button className={styles.primary} disabled={busy||uploading||!!uploadFile} type="submit">{busy?<LoaderCircle className={styles.spin} size={15}/>:<Check size={15}/>} {editingId?'Save changes':'Create claim'}</button></div>
      </form>
    </div>}
    {paymentOpen&&active&&<div className={styles.overlay} role="presentation"><form className={`${styles.dialog} ${styles.smallDialog}`} onSubmit={e=>void recordPayment(e)}>
      <div className={styles.dialogHeader}><h2>Record repayment</h2><button type="button" aria-label="Close" onClick={()=>setPaymentOpen(false)}><X size={17}/></button></div>
      <p className={styles.muted}>Remaining balance: {currency(active.outstanding)}</p>
      <label>Amount ($)<input required type="number" min="0.01" step="0.01" max={active.outstanding} value={paymentAmount} onChange={e=>setPaymentAmount(e.target.value)}/></label>
      <label>Payment date<input required type="date" value={paymentDate} onChange={e=>setPaymentDate(e.target.value)}/></label>
      <label>Note (optional)<input maxLength={250} value={paymentNote} onChange={e=>setPaymentNote(e.target.value)} placeholder="Cash, Venmo, employer reimbursement…"/></label>
      <div className={styles.dialogActions}><button type="button" className={styles.secondary} onClick={()=>setPaymentOpen(false)}>Cancel</button><button type="submit" disabled={busy} className={styles.primary}>Record repayment</button></div>
    </form></div>}
    {preview&&<div className={styles.overlay} role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setPreview('');}}><div className={`${styles.dialog} ${styles.previewDialog}`}><div className={styles.dialogHeader}><h2>Supporting document</h2><button onClick={()=>setPreview('')} aria-label="Close"><X size={16}/></button></div>{previewType==='application/pdf'?<iframe title="Supporting document" src={preview}/>:<img alt="Supporting reimbursement evidence" src={preview}/>}</div></div>}
  </main>;
}
