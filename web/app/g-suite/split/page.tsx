"use client";

import Link from "next/link";
import {
  ArrowDownLeft, ArrowLeft, ArrowRight, ArrowUpRight, Check, CheckCircle2,
  ChevronRight, CircleDollarSign, CreditCard, FileText, LoaderCircle,
  Plus, Receipt, ShieldCheck, Trash2, UsersRound, Wallet, X, Pencil, Link2, RefreshCw, History, Copy, Upload, Paperclip, Download,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  api, fetchGroupSplitReceipt, type SavedReceipt, type SplitExpenseInput, type SplitGroup,
  type SplitGroupSummary, type SplitMethod, type SplitSuggestion, type SplitExpense, type SplitActivity,
} from "@/lib/api";
import s from "./split.module.css";

function today() {
  const d = new Date();
  const yy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}
const money = (amount: string | number) => {
  const n = Number(amount);
  return (n < 0 ? "−" : "") + "$" + Math.abs(Number.isFinite(n) ? n : 0).toLocaleString("en-US", {minimumFractionDigits:2,maximumFractionDigits:2});
};
const moneyOrBlank = (value:string) => /^\d+(\.\d{1,2})?$/.test(value.trim()) && Number(value) > 0;
const countWords = (n:number) => n === 1 ? "person" : "people";

const emptyExpense = () => ({ title:"", amount:"", spent_on:today(), paid_by_id:0, method:"equal" as SplitMethod, receipt_id:null as number|null, remove_receipt:false });

export default function GSplitPage() {
  const [groups, setGroups] = useState<SplitGroupSummary[]>([]);
  const [group, setGroup] = useState<SplitGroup | null>(null);
  const [receipts, setReceipts] = useState<SavedReceipt[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [yourName, setYourName] = useState("You");
  const [people, setPeople] = useState("");
  const [newPerson, setNewPerson] = useState("");
  const [expense, setExpense] = useState(emptyExpense);
  const [shares, setShares] = useState<Record<number,string>>({});
  const [showExpense, setShowExpense] = useState(false);
  const [selectedReceiptId, setSelectedReceiptId] = useState<number | null>(null);
  const [receiptMode, setReceiptMode] = useState<'closed'|'saved'|'upload'>('closed');
  const [uploadFile, setUploadFile] = useState<File|null>(null);
  const [receiptPreview, setReceiptPreview] = useState<string>('');
  const [previewLoading, setPreviewLoading] = useState(false);
  const [saveToPersonalVault, setSaveToPersonalVault] = useState(false);
  const uploadRef = useRef<HTMLInputElement|null>(null);
  const uploadSequence = useRef(0);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingRevision, setEditingRevision] = useState(1);
  const [inviteCode, setInviteCode] = useState("");
  const [shareLink, setShareLink] = useState("");
  const rightPanel = useRef<HTMLDivElement | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [all, allReceipts] = await Promise.all([api.splitGroups(), api.listSmartReceipts()]);
      setGroups(all);
      setReceipts(allReceipts);
      const codeFromQuery = new URLSearchParams(window.location.search).get("invite") || "";
      if (codeFromQuery) setInviteCode(codeFromQuery);
      const idFromQuery = Number(new URLSearchParams(window.location.search).get("group"));
      const requested = Number.isInteger(idFromQuery) && idFromQuery > 0 && all.some(g => g.id === idFromQuery) ? idFromQuery : (all[0]?.id ?? null);
      if (requested) {
        const loaded = await api.splitGroup(requested);
        setGroup(loaded);
        setSelected(requested);
        const receiptParam = Number(new URLSearchParams(window.location.search).get("receipt"));
        if (receiptParam > 0 && allReceipts.some(r => r.id === receiptParam)) {
          setSelectedReceiptId(receiptParam);
          setShowExpense(true);
        }
      } else if (!codeFromQuery) {
        setShowCreate(true);
      }
    } catch (err) { setError((err as Error).message); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  // Other signed-in group members see newly saved edits within ~20 seconds.
  // Don't overwrite a form somebody is currently working on.
  useEffect(() => {
    if (!group || busy || showCreate || showExpense) return;
    let active = true;
    const refresh = window.setInterval(async () => {
      try {
        const updated = await api.splitGroup(group.id);
        if (active) setGroup(updated);
      } catch { /* Keep the last good state; manual Refresh shows errors. */ }
    }, 20000);
    return () => { active = false; window.clearInterval(refresh); };
  }, [group?.id, busy, showCreate, showExpense]); // eslint-disable-line react-hooks/exhaustive-deps

  const nameOf = (memberId:number) => group?.members.find(m => m.id === memberId)?.name ?? "Unknown member";
  const self = group?.members.find(m => m.is_self);
  const ownBalance = Number(self?.balance || 0);
  const totalOwed = group?.members.filter(m => Number(m.balance) > 0).reduce((v, m) => v + Number(m.balance), 0) || 0;
  const totalDue = group?.members.filter(m => Number(m.balance) < 0).reduce((v, m) => v + Math.abs(Number(m.balance)), 0) || 0;

  useEffect(() => {
    if (!group) return;
    setExpense(v => ({...v, paid_by_id: v.paid_by_id && group.members.some(m => m.id === v.paid_by_id) ? v.paid_by_id : (group.members.find(m => m.is_self)?.id ?? group.members[0]?.id ?? 0)}));
  }, [group?.id, group?.members.length]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!selectedReceiptId) return;
    const receipt = receipts.find(r => r.id === selectedReceiptId);
    if (!receipt) return;
    setExpense(v => ({...v, title:receipt.merchant, amount:receipt.total, spent_on:receipt.purchase_date, receipt_id:receipt.id}));
  }, [selectedReceiptId, receipts]);

  const computedShares = useMemo(() => {
    const members = group?.members || [];
    const amountCents = Math.round(Number(expense.amount || 0) * 100);
    if (!Number.isFinite(amountCents) || amountCents <= 0 || !members.length) return {} as Record<number,number>;
    const next:Record<number,number> = {};
    if (expense.method === "equal") {
      const base = Math.floor(amountCents / members.length);
      const rem = amountCents % members.length;
      members.forEach((m, i) => { next[m.id] = (base + (i < rem ? 1 : 0))/100; });
    } else if (expense.method === "custom") {
      members.forEach(m => { next[m.id] = Number(shares[m.id] || 0); });
    } else {
      const raw = members.map(m => amountCents * Number(shares[m.id] || 0) / 100);
      const whole = raw.map(n => Math.floor(n));
      const remainder = amountCents - whole.reduce((sum, n) => sum + n, 0);
      const priority = members.map((m, i) => i).sort((a, b) => (raw[b]-whole[b])-(raw[a]-whole[a]) || a-b);
      if (remainder > 0 && remainder <= members.length) priority.slice(0, remainder).forEach(i => { whole[i] += 1; });
      members.forEach((m, i) => { next[m.id] = whole[i] / 100; });
    }
    return next;
  }, [group, expense.amount, expense.method, shares]);
  const enteredSum = expense.method === "percentage"
    ? (group?.members.reduce((sum, m) => sum + Number(shares[m.id] || 0), 0) || 0)
    : (group?.members.reduce((sum, m) => sum + Number(computedShares[m.id] || 0), 0) || 0);

  function selectMethod(method:SplitMethod) {
    setExpense(v => ({...v, method}));
    if (!group) return;
    if (method === "custom") {
      const amount = Number(expense.amount || 0);
      const cents = Math.round(amount * 100);
      const base = Math.floor(cents / group.members.length);
      const extra = cents % group.members.length;
      setShares(Object.fromEntries(group.members.map((m,i) => [m.id, ((base + (i < extra ? 1 : 0))/100).toFixed(2)])));
    } else if (method === "percentage") {
      const base = Math.floor(10000 / group.members.length);
      const extra = 10000 % group.members.length;
      setShares(Object.fromEntries(group.members.map((m,i) => [m.id, ((base + (i < extra ? 1 : 0))/100).toFixed(2)])));
    }
  }

  async function changeGroup(id:number) {
    if (busy || id === selected) return;
    setBusy(true); setError(""); setSuccess(""); setShowExpense(false); setSelectedReceiptId(null);setEditingId(null);
    try { setGroup(await api.splitGroup(id)); setSelected(id); setExpense(emptyExpense()); setShares({}); }
    catch(e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }

  async function createGroup(e:FormEvent) {
    e.preventDefault(); if (busy) return;
    setBusy(true);setError("");setSuccess("");
    try {
      const members = people.split(/[,\n]/).map(n => n.trim()).filter(Boolean);
      const next = await api.createSplitGroup({name:groupName.trim(), your_name:yourName.trim(), people:members});
      setGroups(old => [{id:next.id,name:next.name,created_at:next.created_at},...old]);
      setGroup(next);setSelected(next.id);setShowCreate(false);setGroupName("");setPeople("");setNewPerson("");
      setExpense({...emptyExpense(),paid_by_id:next.members.find(m=>m.is_self)?.id||0});
      setSuccess("Group created. Add your first shared expense whenever you're ready.");
    } catch(err) { setError((err as Error).message); }
    finally { setBusy(false); }
  }

  async function addPerson(e:FormEvent) {
    e.preventDefault(); if (!group || busy) return;
    setBusy(true);setError("");setSuccess("");
    try {
      const next = await api.addSplitMember(group.id,newPerson.trim());
      setGroup(next);setNewPerson("");setSuccess("Member added to your group.");
    } catch(err) { setError((err as Error).message); }
    finally { setBusy(false); }
  }

  async function addExpense(e:FormEvent) {
    e.preventDefault(); if (!group || busy) return;
    setBusy(true);setError("");setSuccess("");
    try {
      const payload:SplitExpenseInput = {
        title:expense.title.trim(), amount:expense.amount, spent_on:expense.spent_on,
        paid_by_id:expense.paid_by_id, method:expense.method, receipt_id:expense.receipt_id,
        shares:expense.method === "equal" ? [] : group.members.map(m=>({member_id:m.id,value:shares[m.id] || "0"})),
        remove_receipt:expense.remove_receipt,
      };
      let next:SplitGroup;
      if (uploadFile) {
        const form=new FormData();
        form.append('file',uploadFile);
        form.append('data',JSON.stringify(editingId!==null?{...payload,revision:editingRevision}:payload));
        form.append('save_to_vault',String(saveToPersonalVault));
        next=editingId!==null
          ? await api.editUploadedSplitExpense(group.id,editingId,form)
          : await api.uploadSplitExpense(group.id,form);
      } else {
        next=editingId!==null
          ? await api.editSplitExpense(group.id, editingId, {...payload, revision:editingRevision})
          : await api.addSplitExpense(group.id,payload);
      }
      setGroup(next);setExpense({...emptyExpense(),paid_by_id:next.members.find(m=>m.is_self)?.id||0});
      uploadSequence.current++;setPreviewLoading(false);
      setShares({});setShowExpense(false);setSelectedReceiptId(null);setEditingId(null);
      setUploadFile(null);setReceiptMode('closed');setReceiptPreview('');setSaveToPersonalVault(false);
      setSuccess(editingId !== null ? "Expense updated. Everyone in this group can view the edit history." : "Expense split saved. Group balances are updated.");
    } catch(err) { setError((err as Error).message); }
    finally { setBusy(false); }
  }


  function startExpense() {
    uploadSequence.current++;
    setEditingId(null); setSelectedReceiptId(null); setShares({});
    setReceiptMode('closed');setUploadFile(null);setReceiptPreview('');setSaveToPersonalVault(false);
    setExpense({...emptyExpense(), paid_by_id:group?.members.find(m=>m.is_self)?.id ?? 0});
    setShowExpense(true); setShowCreate(false);
    rightPanel.current?.scrollTo({top:0,behavior:'smooth'});
  }

  function startEdit(item:SplitExpense) {
    if (!group) return;
    uploadSequence.current++;
    setShowCreate(false);setShowExpense(true);setEditingId(item.id);
    setEditingRevision(item.revision || 1);setSelectedReceiptId(null);
    setReceiptMode('closed');setUploadFile(null);setReceiptPreview('');setSaveToPersonalVault(false);
    // The original percentages were not stored in v0.9.1. Exact saved amounts
    // preserve balances when an older percentage split is opened for editing.
    setExpense({title:item.title, amount:item.amount,spent_on:item.spent_on,
                paid_by_id:item.paid_by_id, receipt_id:item.receipt_id,remove_receipt:false,
                method:item.method === 'percentage' ? 'custom' : item.method});
    setShares(Object.fromEntries(item.shares.map(share=>[share.member_id,share.amount])));
    setError('');setSuccess('');
    rightPanel.current?.scrollTo({top:0,behavior:'smooth'});
  }

  function stopEdit() {
    uploadSequence.current++;
    setEditingId(null);setSelectedReceiptId(null);setShowExpense(false);
    setReceiptMode('closed');setUploadFile(null);setReceiptPreview('');setSaveToPersonalVault(false);
    setExpense({...emptyExpense(),paid_by_id:group?.members.find(m=>m.is_self)?.id ?? 0});setShares({});
  }

  async function inviteMember(memberId:number) {
    if (!group || busy) return;
    setBusy(true);setError('');setSuccess('');
    try {
      const invite = await api.createSplitInvite(group.id,memberId);
      const link = `${window.location.origin}/g-suite/split?invite=${encodeURIComponent(invite.code)}`;
      setShareLink(link);
      try {
        await navigator.clipboard.writeText(link);
        setSuccess(`Invite link for ${invite.member_name} copied. Valid once for 7 days.`);
      } catch {
        setSuccess(`Invitation created for ${invite.member_name}. Copy the link below to share it.`);
      }
    } catch(err){setError((err as Error).message)}finally{setBusy(false)}
  }

  async function disconnectMember(memberId:number, name:string) {
    if (!group || busy || !window.confirm(`Disconnect ${name}'s GInfinity account from this group? Their recorded shares will remain.`)) return;
    setBusy(true);setError('');setSuccess('');
    try {setGroup(await api.disconnectSplitMember(group.id,memberId));setSuccess(`${name}'s account disconnected; their existing expense shares remain.`)}
    catch(err){setError((err as Error).message)}finally{setBusy(false)}
  }

  async function joinGroup() {
    if (!inviteCode || busy) return;
    setBusy(true);setError('');setSuccess('');
    try {
      const joined = await api.joinSplitInvite(inviteCode);
      setGroup(joined);setSelected(joined.id);setInviteCode('');setShowCreate(false);
      const all = await api.splitGroups();setGroups(all);
      window.history.replaceState({},'',`/g-suite/split?group=${joined.id}`);
      setSuccess(`You joined ${joined.name}. You can now view the shared group and edits.`);
    }catch(err){setError((err as Error).message)}finally{setBusy(false)}
  }

  async function refreshGroup() {
    if (!group || busy) return;
    setBusy(true);setError('');
    try {setGroup(await api.splitGroup(group.id));}
    catch(err){setError((err as Error).message)}finally{setBusy(false)}
  }

  function describeChanges(a:SplitActivity) {
    if (!a.before || !a.after) return '';
    const names:Record<string,string> = {title:'Description',amount:'Amount',spent_on:'Date',paid_by_id:'Payer',method:'Method',shares:'Shares',receipt_filename:'Receipt'};
    return Object.entries(names).filter(([key])=>JSON.stringify(a.before?.[key])!==JSON.stringify(a.after?.[key]))
      .map(([key,label])=>{
        if(key==='shares')return 'Shares: updated';
        const before=key==='paid_by_id'?nameOf(Number(a.before?.[key])):String(a.before?.[key]??'');
        const after=key==='paid_by_id'?nameOf(Number(a.after?.[key])):String(a.after?.[key]??'');
        return `${label}: ${before} → ${after}`;
      }).join(' · ');
  }

  async function settle(suggestion:SplitSuggestion) {
    if (!group || busy) return;
    if (!window.confirm(`Record a repayment of ${money(suggestion.amount)} from ${nameOf(suggestion.from_member_id)} to ${nameOf(suggestion.to_member_id)}? Only confirm if the money was actually paid.`)) return;
    setBusy(true);setError("");setSuccess("");
    try {
      setGroup(await api.settleSplitBalance(group.id,{...suggestion,settled_on:today()}));
      setSuccess("Repayment recorded. Balances updated.");
    } catch(err) {setError((err as Error).message);} finally {setBusy(false);}
  }

  async function removeExpense(expenseId:number) {
    if (!group || busy || !window.confirm("Remove this expense and recalculate the group balances?")) return;
    setBusy(true);setError("");setSuccess("");
    try {setGroup(await api.removeSplitExpense(group.id,expenseId));setSuccess("Expense removed.");}
    catch(err){setError((err as Error).message);}finally{setBusy(false);}
  }

  async function undoSettlement(settlementId:number) {
    if (!group || busy || !window.confirm("Undo this recorded repayment? Balances will be recalculated.")) return;
    setBusy(true);setError("");setSuccess("");
    try {setGroup(await api.removeSplitSettlement(group.id,settlementId));setSuccess("Repayment reversed.");}
    catch(err){setError((err as Error).message);}finally{setBusy(false);}
  }

  async function deleteGroup() {
    if (!group || busy || !window.confirm(`Delete ${group.name}? Only empty groups can be deleted.`)) return;
    setBusy(true);setError("");setSuccess("");
    try {
      await api.removeSplitGroup(group.id);
      const remaining = groups.filter(g => g.id !== group.id);
      setGroups(remaining);
      if (remaining.length) {const next = await api.splitGroup(remaining[0].id);setGroup(next);setSelected(next.id);}
      else {setGroup(null);setSelected(null);setShowCreate(true);}
      setSuccess("Empty group deleted.");
    } catch(err) {setError((err as Error).message);}finally{setBusy(false);}
  }

  function receiptChange(value:string) {
    uploadSequence.current++;
    if (!value) {setSelectedReceiptId(null);setExpense(v=>({...v,receipt_id:null,remove_receipt:true}));return;}
    const id=Number(value);
    if (!receipts.some(r=>r.id===id)) return;
    setSelectedReceiptId(id);
    setUploadFile(null);setReceiptPreview('');setSaveToPersonalVault(false);
    setExpense(v=>({...v,receipt_id:id,remove_receipt:false}));
  }

  async function chooseUpload(file:File|undefined) {
    if (!file) return;
    if(file.size>5*1024*1024 || !/\.(jpe?g|png|webp|pdf)$/i.test(file.name)){
      setError('Choose a JPG, PNG, WEBP or PDF receipt smaller than 5 MB.');return;
    }
    const sequence=++uploadSequence.current;
    setError('');setReceiptMode('upload');setUploadFile(file);setSaveToPersonalVault(false);
    setReceiptPreview('Scanning locally. Review the extracted details before saving.');
    setSelectedReceiptId(null);setExpense(v=>({...v,receipt_id:null,remove_receipt:false}));
    setPreviewLoading(true);
    try {
      const body=new FormData();body.append('file',file);
      const result=await api.previewSmartReceipt(body);
      if(sequence!==uploadSequence.current)return;
      const suggestions=result.suggestions;
      setExpense(v=>({...v,
        title:suggestions.merchant?.trim() || v.title,
        amount:/^\d+(\.\d{1,2})?$/.test(suggestions.total||'') && Number(suggestions.total)>0 ? suggestions.total : v.amount,
        spent_on:/^\d{4}-\d{2}-\d{2}$/.test(suggestions.purchase_date||'') ? suggestions.purchase_date : v.spent_on,
      }));
      setReceiptPreview(result.already_saved
        ? 'Already in your private Smart Receipts. Saving a shared copy will not create a second expense transaction.'
        : (result.warnings?.length ? 'AI suggestions need review: '+result.warnings.slice(0,2).join(' · ') : 'AI scan complete. Confirm the description, date and total.'));
    }catch(err){if(sequence===uploadSequence.current)setReceiptPreview(`Receipt selected. AI scan was unavailable (${(err as Error).message}). Enter its details manually.`)}
    finally{if(sequence===uploadSequence.current)setPreviewLoading(false)}
  }

  function removeAttachedReceipt(){
    uploadSequence.current++;setPreviewLoading(false);
    setUploadFile(null);setSelectedReceiptId(null);setReceiptMode('closed');setReceiptPreview('');setSaveToPersonalVault(false);
    setExpense(v=>({...v,receipt_id:null,remove_receipt:true}));
  }

  async function viewReceipt(item:SplitExpense){
    if(!group)return;
    try{
      const blob=await fetchGroupSplitReceipt(group.id,item.id);
      const url=URL.createObjectURL(blob);
      const extension=blob.type==='application/pdf'?'pdf':blob.type==='image/png'?'png':blob.type==='image/webp'?'webp':'jpg';
      const anchor=document.createElement('a');anchor.href=url;
      anchor.download=`split-receipt-${item.id}.${extension}`;anchor.click();
      window.setTimeout(()=>URL.revokeObjectURL(url),60000);
    }catch(err){setError((err as Error).message)}
  }

  return <div className={s.page}>
    <Link href="/g-suite" className={s.back}><ArrowLeft size={15}/> Back to G Suite</Link>
    <header className={s.compactHeader}>
      <div className={s.compactIdentity}>
        <span className={s.compactOverline}><UsersRound size={14}/> G SUITE / SHARED FINANCES</span>
        <h1>Split Bills</h1>
      </div>
      <div className={s.compactActions}>
        <button className={s.compactPrimary} onClick={()=>{setShowCreate(true);setShowExpense(false);setEditingId(null);}}><Plus size={16}/> New group</button>
        {group && <><button className={s.compactSecondary} onClick={()=>void refreshGroup()} disabled={busy} title="Refresh shared balances"><RefreshCw size={14}/> Refresh</button>
        <button className={s.compactSecondary} onClick={startExpense}><Plus size={16}/> Add expense</button></>}
      </div>
    </header>

    {inviteCode && <div className={s.joinBanner}><div><strong>You've been invited to a G Split group</strong><span>Sign in with your own GInfinity account to claim your member slot. Invite links work once and expire after 7 days.</span></div><button className={s.primary} disabled={busy} onClick={()=>void joinGroup()}><UsersRound size={15}/> Join group</button><button className={s.iconButton} aria-label="Dismiss invitation" onClick={()=>{setInviteCode('');window.history.replaceState({},'', '/g-suite/split');}}><X size={15}/></button></div>}
    {error && <div className={s.error} role="alert"><X size={16}/><span>{error}</span><button type="button" onClick={()=>setError("")} aria-label="Dismiss error"><X size={15}/></button></div>}
    {success && <div className={s.success} role="status"><CheckCircle2 size={17}/>{success}</div>}
    {shareLink && <div className={s.shareBanner}><Link2 size={16}/><input readOnly aria-label="Invite link" value={shareLink} onFocus={e=>e.target.select()}/><button type="button" className={s.secondary} onClick={()=>void navigator.clipboard?.writeText(shareLink)}><Copy size={14}/> Copy</button><button type="button" aria-label="Dismiss link" className={s.iconButton} onClick={()=>setShareLink('')}><X size={14}/></button></div>}

    {loading ? <div className={s.loading}><LoaderCircle size={21} className={s.spin}/> Loading your private split groups…</div> : <>
      <div className={s.overview}>
        <div className={s.metric}><div className={s.metricHeader}><Wallet size={16}/> Total group spending</div><strong>{money(group?.total_expenses || "0")}</strong><span>Recorded in this group, not posted to your ledger</span></div>
        <div className={s.metric}><div className={s.metricHeader}><ArrowDownLeft size={16}/> You&apos;re owed</div><strong>{money(Math.max(ownBalance,0))}</strong><span>{ownBalance > 0 ? "Others can repay you" : "Nothing owed to you right now"}</span></div>
        <div className={s.metric}><div className={s.metricHeader}><ArrowUpRight size={16}/> You owe</div><strong>{money(Math.max(-ownBalance,0))}</strong><span>{ownBalance < 0 ? "You can settle up" : "You're all caught up"}</span></div>
        <div className={s.metric}><div className={s.metricHeader}><UsersRound size={16}/> Group balance</div><strong>{group?.members.length || 0} <small>{countWords(group?.members.length || 0)}</small></strong><span>{money(totalOwed)} owed · {money(totalDue)} due</span></div>
      </div>

      <div className={s.columns}>
        <aside className={s.left}>
          <section className={s.panel}>
            <div className={s.panelHeading}><div><span className={s.kicker}>YOUR CIRCLES</span><h2>Groups</h2></div><button className={s.iconButton} onClick={()=>{setShowCreate(true);setShowExpense(false);setEditingId(null);}} title="Create a group" aria-label="Create a group"><Plus size={18}/></button></div>
            {groups.length === 0 && <p className={s.emptySmall}>No groups yet. Create one for a dinner, trip, or shared apartment.</p>}
            <div className={s.groupList}>
              {groups.map(g=><button key={g.id} disabled={busy} onClick={()=>void changeGroup(g.id)} className={`${s.groupRow} ${selected === g.id ? s.groupSelected : ""}`} aria-pressed={selected===g.id}>
                <span className={s.avatar}><UsersRound size={18}/></span><span className={s.groupText}><strong>{g.name}</strong><small>Shared finances</small></span><ChevronRight size={16}/>
              </button>)}
            </div>
          </section>
          {group && <section className={s.panel}>
            <div className={s.panelHeading}><div><span className={s.kicker}>SHARED WITH</span><h2>People <span className={s.count}>{group.members.length}</span></h2></div></div>
            <div className={s.people}>
              {group.members.map((m,i)=><div key={m.id} className={s.person}>
                <div className={s.personSymbol}>{m.name.trim().charAt(0).toUpperCase() || "?"}</div>
                <div className={s.personName}><strong>{m.name}</strong><small>{m.is_self ? "You · signed in" : m.is_linked ? "Connected account" : `Not linked · Member ${i+1}`}</small></div>
                <span className={`${s.memberAmount} ${Number(m.balance)>0?s.positive:Number(m.balance)<0?s.negative:""}`}>{Number(m.balance)===0?"Settled":money(m.balance)}</span>
                {group.is_owner && m.is_linked && !m.is_self && <button className={s.inviteButton} type="button" disabled={busy} title={`Disconnect ${m.name}'s account`} onClick={()=>void disconnectMember(m.id,m.name)}><X size={13}/> Disconnect</button>}
                {group.is_owner && !m.is_linked && <button className={s.inviteButton} disabled={busy} title={`Create an invite for ${m.name}`} type="button" onClick={()=>void inviteMember(m.id)}><Link2 size={13}/> Invite</button>}
              </div>)}
            </div>
            {group.is_owner && <form onSubmit={addPerson} className={s.addMember}>
              <input value={newPerson} onChange={e=>setNewPerson(e.target.value)} placeholder="Add a person" aria-label="New member name" maxLength={80} required/>
              <button disabled={busy || group.members.length>=25} aria-label="Add member" title="Add member"><Plus size={18}/></button>
            </form>}
            <p className={s.footnote}>Invite each unlinked person to connect their own GInfinity account. Shared data requires the same backend and database.</p>
          </section>}
        </aside>

        <div className={s.right} ref={rightPanel}>
          {showCreate && <section className={s.panel}>
            <div className={s.panelHeading}><div><span className={s.kicker}>START SOMETHING TOGETHER</span><h2>Create a split group</h2></div>{group && <button aria-label="Close group form" className={s.iconButton} onClick={()=>setShowCreate(false)}><X size={18}/></button>}</div>
            <form className={s.form} onSubmit={createGroup}>
              <div className={s.formGrid}>
                <label>Group name<input autoFocus placeholder="Weekend in NYC" maxLength={100} required value={groupName} onChange={e=>setGroupName(e.target.value)}/></label>
                <label>Your display name<input maxLength={80} required value={yourName} onChange={e=>setYourName(e.target.value)}/></label>
              </div>
              <label>Other people <span className={s.optional}>separate names with commas or new lines</span><textarea rows={3} placeholder="Alex, Jamie, Taylor" value={people} onChange={e=>setPeople(e.target.value)}/></label>
              <p className={s.helper}>You&apos;ll be included automatically. Add up to 24 other people.</p>
              <button className={s.primary} disabled={busy}>{busy?<LoaderCircle size={16} className={s.spin}/>:<Plus size={16}/>} Create group</button>
            </form>
          </section>}

          {group && <>
            <section className={s.panel}>
              <div className={s.panelHeading}><div><span className={s.kicker}>ACTIVE GROUP</span><h2>{group.name}</h2><p>Share expenses fairly, with every cent accounted for.</p></div><button className={s.secondary} onClick={startExpense}><Plus size={15}/> Add expense</button></div>
              {showExpense && <form onSubmit={addExpense} className={s.expenseForm}>
                <div className={s.formTop}><div className={s.labelCaps}>{editingId ? `EDIT EXPENSE · REVISION ${editingRevision}` : 'NEW SHARED EXPENSE'}</div><button type="button" className={s.iconButton} onClick={stopEdit} aria-label="Close expense form"><X size={16}/></button></div>
                <div className={s.receiptBlock}>
                  <span className={s.receiptTitle}><Paperclip size={14}/> RECEIPT (OPTIONAL)</span>
                  <div className={s.receiptActions}>
                    <button type="button" className={receiptMode==='saved'?s.receiptActionActive:s.receiptAction} onClick={()=>{uploadSequence.current++;setPreviewLoading(false);setReceiptMode('saved');setUploadFile(null);setReceiptPreview('');setSaveToPersonalVault(false);}}><Receipt size={16}/> Use saved receipt</button>
                    <button type="button" className={receiptMode==='upload'?s.receiptActionActive:s.receiptAction} onClick={()=>uploadRef.current?.click()}><Upload size={16}/> Upload receipt</button>
                  </div>
                  <input ref={uploadRef} type="file" hidden accept="image/jpeg,image/png,image/webp,application/pdf" onChange={e=>{void chooseUpload(e.target.files?.[0]);e.target.value='';}} aria-label="Upload receipt image or PDF"/>
                  {receiptMode==='saved' && <label className={s.receiptSelector}>Choose a saved receipt
                    <select value={selectedReceiptId ?? (expense.receipt_id && receipts.some(r=>r.id===expense.receipt_id)?expense.receipt_id:'')} onChange={e=>receiptChange(e.target.value)}>
                      <option value="">Select a receipt…</option>
                      {receipts.map(r=><option key={r.id} value={r.id}>{r.merchant} · {money(r.total)} · {r.purchase_date}</option>)}
                    </select>
                    <small>Choosing a receipt shares a copy of its original file with this group, when available. Your personal vault stays private.</small>
                  </label>}
                  {receiptMode==='upload' && uploadFile && <div className={s.receiptUploadStatus}>
                    <div><FileText size={16}/><strong>{uploadFile.name}</strong><span>{(uploadFile.size/1024).toFixed(0)} KB</span></div>
                    <p>{previewLoading?'Scanning receipt with local AI…':receiptPreview}</p>
                    <label className={s.saveVault}><input type="checkbox" checked={saveToPersonalVault} onChange={e=>setSaveToPersonalVault(e.target.checked)}/> Also save to my private Smart Receipts (receipt only; no ledger transaction)</label>
                  </div>}
                  {editingId!==null && (group.expenses.find(e=>e.id===editingId)?.has_group_receipt || expense.receipt_id) && !uploadFile && <div className={s.linkedReceipt}>
                    <span><CheckCircle2 size={14}/> {expense.receipt_id ? 'Saved receipt linked' : 'Receipt attached'} · viewable by group members when the original file is available</span>
                    <button type="button" onClick={removeAttachedReceipt}>Remove attachment</button>
                  </div>}
                  {(expense.receipt_id || uploadFile) && <p className={s.receiptHint}>You can adjust the amount, including tips or discounts. Everyone will see the revised split and edit history.</p>}
                </div>
                <div className={s.formGrid}>
                  <label className={s.wide}>What was this for?<input required maxLength={160} placeholder="Dinner, groceries, gas, hotel…" value={expense.title} onChange={e=>setExpense(v=>({...v,title:e.target.value}))}/></label>
                  <label>Total amount ($)<input type="number" min="0.01" step="0.01" required value={expense.amount} onChange={e=>setExpense(v=>({...v,amount:e.target.value}))} placeholder="0.00"/></label>
                  <label>Date<input type="date" required value={expense.spent_on} onChange={e=>setExpense(v=>({...v,spent_on:e.target.value}))}/></label>
                  <label className={s.wide}>Who paid?<select value={expense.paid_by_id} onChange={e=>setExpense(v=>({...v,paid_by_id:Number(e.target.value)}))}>{group.members.map(m=><option key={m.id} value={m.id}>{m.name}{m.is_self?" (you)":""}</option>)}</select></label>
                </div>
                <div className={s.splitModeLabel}>HOW WOULD YOU LIKE TO SPLIT?</div>
                <div className={s.modeGroup} role="group" aria-label="Split method">
                  {(["equal","custom","percentage"] as SplitMethod[]).map(method=><button key={method} type="button" aria-pressed={expense.method===method} className={expense.method===method?s.modeActive:""} onClick={()=>selectMethod(method)}>{method==="equal"?"Equally":method==="custom"?"By amount":"By percentage"}</button>)}
                </div>
                <div className={s.shares}>
                  {group.members.map(m=><div key={m.id} className={s.shareRow}>
                    <span>{m.name}{m.is_self?" (you)":""}</span>
                    {expense.method==="equal"?<strong>{money(computedShares[m.id]||0)}</strong>:<div className={s.shareInput}><span>{expense.method==="percentage"?"%":"$"}</span><input type="number" min="0" step="0.01" required value={shares[m.id]??""} onChange={e=>setShares(v=>({...v,[m.id]:e.target.value}))} aria-label={`${m.name} ${expense.method==='percentage'?'percentage':'amount'}`}/></div>}
                  </div>)}
                </div>
                {expense.method!=="equal" && <div className={s.sumNotice}>
                  {expense.method==="percentage"?`Percentage total: ${enteredSum.toFixed(2)}% (must be 100%)`:`Allocated: ${money(enteredSum)} of ${money(expense.amount||0)}`}
                </div>}
                <div className={s.formFoot}><div><ShieldCheck size={15}/> Saved only to G Split — no new bank transaction.</div><button disabled={busy || previewLoading || !moneyOrBlank(expense.amount) || (expense.method === "percentage" && Math.abs(enteredSum-100) > .001) || (expense.method === "custom" && Math.abs(enteredSum-Number(expense.amount)) > .001)} className={s.primary}>{busy?<LoaderCircle size={17} className={s.spin}/>:<Check size={17}/>} {editingId ? "Save changes" : "Save expense"}</button></div>
              </form>}
              <div className={s.activityHeader}><h3>Shared expenses <span className={s.count}>{group.expenses.length}</span></h3><span>Latest first</span></div>
              {group.expenses.length===0?<div className={s.emptyActivity}><CircleDollarSign size={28}/><strong>No expenses yet</strong><p>Add the first bill and we&apos;ll calculate everyone&apos;s share.</p><button className={s.secondary} onClick={()=>setShowExpense(true)}><Plus size={15}/> Add first expense</button></div>:
                <div className={s.expenseList}>{group.expenses.map(item=><div className={s.expenseRow} key={item.id}>
                  <div className={s.expenseIcon}>{item.receipt_id?<FileText size={18}/>:<CreditCard size={18}/>}</div>
                  <div className={s.expenseInfo}><strong>{item.title} {item.edited_at && <span className={s.editedBadge} title={`Edited ${new Date(item.edited_at).toLocaleString()}`}>Edited · {item.edited_by || 'A member'}</span>}</strong><span>{item.spent_on} · Paid by {nameOf(item.paid_by_id)} · {item.method=== "percentage"?"Percentage":item.method==="custom"?"Custom":"Equal"} split</span><div className={s.expenseShares}>{item.shares.map(sh=><small key={sh.member_id}>{nameOf(sh.member_id)}: {money(sh.amount)}</small>)}</div></div>
                  <div className={s.expenseValue}><strong>{money(item.amount)}</strong>{item.has_group_receipt && <button type="button" className={s.viewReceipt} title="Download shared receipt" aria-label={`View receipt for ${item.title}`} onClick={()=>void viewReceipt(item)}><Download size={13}/> Receipt</button>}<button className={s.editButton} disabled={busy} type="button" title="Edit this expense" aria-label={`Edit ${item.title}`} onClick={()=>startEdit(item)}><Pencil size={15}/></button><button disabled={busy} type="button" title="Delete this expense" aria-label={`Delete ${item.title}`} onClick={()=>void removeExpense(item.id)}><Trash2 size={15}/></button></div>
                </div>)}</div>}
            </section>
            <section className={s.panel}>
              <div className={s.panelHeading}><div><span className={s.kicker}>CLOSE THE LOOP</span><h2>Settle up</h2><p>Suggested payments based on everyone&apos;s net share.</p></div><span className={s.count}>{group.suggestions.length} open</span></div>
              {group.suggestions.length===0?<div className={s.settled}><CheckCircle2 size={25}/><strong>Everyone is settled.</strong><span>All balances in this group are currently even.</span></div>:<div className={s.settlementList}>{group.suggestions.map((item,i)=><div key={`${item.from_member_id}-${item.to_member_id}-${i}`} className={s.settleRow}>
                <div className={s.settleFlow}><span className={s.personSymbol}>{nameOf(item.from_member_id).charAt(0).toUpperCase()}</span><div><strong>{nameOf(item.from_member_id)} <ArrowRight size={13}/> {nameOf(item.to_member_id)}</strong><small>Suggested repayment</small></div></div>
                <strong>{money(item.amount)}</strong><button type="button" className={s.secondary} disabled={busy} onClick={()=>void settle(item)}><Check size={14}/> Mark paid</button>
              </div>)}</div>}
              {group.settlements.length>0 && <div className={s.paidHistory}><h3>Payment history</h3>{group.settlements.map(payment=><div className={s.paymentRow} key={payment.id}><div><strong>{nameOf(payment.from_member_id)} paid {nameOf(payment.to_member_id)}</strong><span>{payment.settled_on} · {money(payment.amount)}</span></div><button title="Undo repayment" aria-label="Undo repayment" type="button" disabled={busy} onClick={()=>void undoSettlement(payment.id)}><X size={15}/></button></div>)}</div>}
              {(group.activity?.length || 0)>0 && <details className={s.activityDetails}>
                <summary><History size={14}/> Group activity <span className={s.count}>{group.activity?.length}</span></summary>
                <div className={s.historyList}>{group.activity?.map(a=><div className={s.historyItem} key={a.id}>
                  <strong>{a.summary}</strong><span>{a.actor} · {new Date(a.at).toLocaleString()}</span>
                  {a.action==='expense_edited' && <small>{describeChanges(a)}</small>}
                </div>)}</div>
              </details>}
              <p className={s.footnote}><ShieldCheck size={13}/> Mark paid only after money changes hands. GInfinity tracks repayments; it does not transfer money.</p>
            </section>
            <div className={s.bottomActions}><Link href="/g-suite/receipts"><Receipt size={15}/> Open Smart Receipts <ArrowRight size={14}/></Link><button disabled={busy || !group.is_owner} className={s.dangerLink} onClick={()=>void deleteGroup()}><Trash2 size={14}/> Delete empty group</button></div>
          </>}
        </div>
      </div>
    </>}
  </div>;
}
