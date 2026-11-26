"use client";

import { GSuiteToolHeader, suitePageClassName } from "@/components/g-suite-tool-header";

import Link from "next/link";
import {
  ArrowDownLeft, ArrowLeft, ArrowRight, ArrowUpRight, Check, CheckCircle2,
  ChevronRight, CircleDollarSign, CreditCard, FileText, LoaderCircle,
  Plus, Receipt, ShieldCheck, Trash2, UsersRound, Wallet, X, Pencil, Link2, RefreshCw, History, Copy, Upload, Paperclip, Download, UserPlus, Settings2, CheckCheck, MessageCircle, Send, Search,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  api, fetchGroupSplitReceipt, type SavedReceipt, type SplitExpenseInput, type SplitGroup,
  type SplitGroupSummary, type SplitMethod, type SplitSuggestion, type SplitExpense, type SplitActivity,
} from "@/lib/api";
import s from "./split.module.css";
import {splitChatApi, type SplitChatMessage} from "@/lib/split-chat-api";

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
  const [showMembers, setShowMembers] = useState(false);
  const [showEditGroup, setShowEditGroup] = useState(false);
  const [editGroupName, setEditGroupName] = useState("");
  // Collaboration workspace: fixed-height lists, selected member profile, private chat.
  const [activeTab, setActiveTab] = useState<'expenses'|'members'|'settle'|'inbox'|'activity'>('expenses');
  const [joinVisible,setJoinVisible] = useState(false);
  const [homeVisible,setHomeVisible] = useState(true);
  const [settleMemberId,setSettleMemberId] = useState<number|null>(null);
  const [settleDirection,setSettleDirection] = useState<'pay'|'receive'>('receive');
  const [settleAmount,setSettleAmount] = useState('');
  const [shareWeights,setShareWeights] = useState(false);
  const [weights,setWeights] = useState<Record<number,string>>({});
  const [groupSearch, setGroupSearch] = useState('');
  const [selectedMemberId, setSelectedMemberId] = useState<number | null>(null);
  const [chatMessages, setChatMessages] = useState<SplitChatMessage[]>([]);
  const [chatUnread, setChatUnread] = useState(0);
  const [chatDraft, setChatDraft] = useState('');
  const [chatSending, setChatSending] = useState(false);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState('');
  const [chatHasOlder, setChatHasOlder] = useState(false);
  const [chatOlderLoading, setChatOlderLoading] = useState(false);
  const chatRequest = useRef(0);
  const chatScroll = useRef<HTMLDivElement | null>(null);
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
      if (new URLSearchParams(window.location.search).get('group')) setHomeVisible(false);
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

  useEffect(() => {
    // Invalidate any in-flight response from the previously selected group.
    chatRequest.current += 1;
    setActiveTab('expenses');
    setChatMessages([]); setChatDraft(''); setChatError(''); setChatUnread(0);
    setChatHasOlder(false); setSelectedMemberId(null);
  }, [group?.id]);

  useEffect(() => {
    if (!group) return;
    const id = group.id;
    const requestId = ++chatRequest.current;
    let alive = true;
    async function refresh() {
      if (document.visibilityState === 'hidden') return;
      try {
        if (activeTab === 'inbox') {
          const page = await splitChatApi.list(id);
          if (!alive || requestId !== chatRequest.current) return;
          setChatMessages(old => old.length && page.messages.length ? [...old.filter(m=>m.id<page.messages[0].id),...page.messages] : page.messages); setChatHasOlder(old => old && page.messages.length>0 ? old : page.has_older); setChatError('');
          const cleared = await splitChatApi.markRead(id);
          if (alive && requestId === chatRequest.current) setChatUnread(cleared.unread_count);
        } else {
          const count = await splitChatApi.unread(id);
          if (alive && requestId === chatRequest.current) setChatUnread(count.unread_count);
        }
      } catch (e) {
        if (alive && requestId === chatRequest.current && activeTab === 'inbox') setChatError((e as Error).message);
      }
    }
    setChatLoading(activeTab === 'inbox');
    void refresh().finally(() => {if(alive && requestId===chatRequest.current)setChatLoading(false);});
    const interval = window.setInterval(() => void refresh(), 15000);
    return () => {alive = false; window.clearInterval(interval);};
  }, [group?.id, activeTab]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (activeTab === 'inbox' && chatScroll.current && !chatOlderLoading) {
      chatScroll.current.scrollTop = chatScroll.current.scrollHeight;
    }
  }, [chatMessages[chatMessages.length - 1]?.id, activeTab]); // eslint-disable-line react-hooks/exhaustive-deps

  async function sendChatMessage(e:FormEvent) {
    e.preventDefault();
    if (!group || chatSending || !chatDraft.trim()) return;
    const id = group.id;
    setChatSending(true);setChatError('');
    try {
      await splitChatApi.send(id,chatDraft.trim());
      setChatDraft('');
      const page = await splitChatApi.list(id);
      if (id === selected) {
        setChatMessages(page.messages);setChatHasOlder(page.has_older);
        const cleared = await splitChatApi.markRead(id);
        setChatUnread(cleared.unread_count);
      }
    } catch(err) {setChatError((err as Error).message);}
    finally {setChatSending(false);}
  }

  async function loadOlderChat() {
    if (!group || !chatMessages.length || chatOlderLoading) return;
    const id=group.id;
    setChatOlderLoading(true);setChatError('');
    try {
      const page=await splitChatApi.list(id,chatMessages[0].id);
      if(id===selected){setChatMessages(old=>[...page.messages,...old.filter(x=>!page.messages.some(m=>m.id===x.id))]);setChatHasOlder(page.has_older);}
    }catch(err){setChatError((err as Error).message);}finally{setChatOlderLoading(false);}
  }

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
    setShareWeights(false);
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
    if (busy) return;
    if (id === selected && group) {setHomeVisible(false);return;}
    setHomeVisible(false);setBusy(true); setError(""); setSuccess(""); setShowExpense(false); setSelectedReceiptId(null);setEditingId(null);
    setShowMembers(false);setShowEditGroup(false);setShareLink("");setActiveTab("expenses");setSelectedMemberId(null);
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
      setHomeVisible(false);setGroup(next);setSelected(next.id);setShowCreate(false);setGroupName("");setPeople("");setNewPerson("");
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
      const shareValues = shareWeights ? (()=>{
        const raw=group.members.map(m=>Math.max(0,Number(weights[m.id]||0)));
        const sum=raw.reduce((a,b)=>a+b,0);
        if(sum<=0) throw new Error('Enter at least one share.');
        const hundredths=raw.map(v=>Math.floor(v/sum*10000));
        let remaining=10000-hundredths.reduce((a,b)=>a+b,0);
        const priority=raw.map((v,i)=>({i,r:v/sum*10000-hundredths[i]})).sort((a,b)=>b.r-a.r);
        for(let i=0;i<remaining;i++)hundredths[priority[i%priority.length].i]++;
        return group.members.map((m,i)=>({member_id:m.id,value:(hundredths[i]/100).toFixed(2)}));
      })() : undefined;
      const payload:SplitExpenseInput = {
        title:expense.title.trim(), amount:expense.amount, spent_on:expense.spent_on,
        paid_by_id:expense.paid_by_id, method:shareWeights ? "percentage" : expense.method, receipt_id:expense.receipt_id,
        shares:shareValues ?? (expense.method === "equal" ? [] : group.members.map(m=>({member_id:m.id,value:shares[m.id] || "0"}))),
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
      setShares({});setShareWeights(false);setShowExpense(false);setSelectedReceiptId(null);setEditingId(null);
      setUploadFile(null);setReceiptMode('closed');setReceiptPreview('');setSaveToPersonalVault(false);
      setSuccess(editingId !== null ? "Expense updated. Everyone in this group can view the edit history." : "Expense split saved. Group balances are updated.");
    } catch(err) { setError((err as Error).message); }
    finally { setBusy(false); }
  }


  function startExpense() {
    uploadSequence.current++;
    setEditingId(null); setSelectedReceiptId(null); setShares({});setShareWeights(false);
    setReceiptMode('closed');setUploadFile(null);setReceiptPreview('');setSaveToPersonalVault(false);
    setExpense({...emptyExpense(), paid_by_id:group?.members.find(m=>m.is_self)?.id ?? 0});
    setShowExpense(true); setShowCreate(false); setActiveTab("expenses");
    rightPanel.current?.scrollTo({top:0,behavior:'smooth'});
  }

  function startEdit(item:SplitExpense) {
    if (!group) return;
    uploadSequence.current++;
    setShowCreate(false);setShowExpense(true);setEditingId(item.id);setShareWeights(false);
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
      setHomeVisible(false);setGroup(joined);setSelected(joined.id);setInviteCode('');setShowCreate(false);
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

  async function recordManualSettlement(e:FormEvent) {
    e.preventDefault();
    if (!group || !self || !settleMemberId || busy) return;
    const amount=Number(settleAmount);
    if (!Number.isFinite(amount) || amount<=0 || !group.members.some(m=>m.id===settleMemberId)) {setError('Enter a valid member and positive payment amount.');return;}
    const from_member_id=settleDirection==='pay'?self.id:settleMemberId;
    const to_member_id=settleDirection==='pay'?settleMemberId:self.id;
    if (!window.confirm(`Record ${money(amount)} as paid by ${nameOf(from_member_id)} to ${nameOf(to_member_id)}? Only record a real payment.`)) return;
    setBusy(true);setError('');setSuccess('');
    try {
      setGroup(await api.settleSplitBalance(group.id,{from_member_id,to_member_id,amount:amount.toFixed(2),settled_on:today()}));
      setSuccess(`Settlement recorded: ${nameOf(from_member_id)} paid ${nameOf(to_member_id)}.`);
      setSettleAmount('');
    }catch(err){setError((err as Error).message);}finally{setBusy(false)}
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

  async function updateGroupName(e:FormEvent) {
    e.preventDefault(); if (!group || busy) return;
    setBusy(true);setError("");setSuccess("");
    try {
      const next=await api.renameSplitGroup(group.id,editGroupName.trim());
      setGroup(next);
      setGroups(old=>old.map(row=>row.id===next.id?{...row,name:next.name}:row));
      setShowEditGroup(false);setSuccess("Group updated. Connected members can see the change in Activity.");
    } catch(err){setError((err as Error).message)}finally{setBusy(false)}
  }

  async function clearActivityNotifications() {
    if (!group || busy) return;
    setBusy(true);setError("");
    try {setGroup(await api.clearSplitNotifications(group.id));setSuccess("Notifications cleared for you. Shared activity history was kept.");}
    catch(err){setError((err as Error).message)}finally{setBusy(false)}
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
      setShowEditGroup(false);setShowMembers(false);setShareLink("");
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

  return <div className={`${s.page} ${suitePageClassName}`}>
    <GSuiteToolHeader title="Split Bills" description="Share expenses, track group balances, and settle up." actions={
      <div className={s.compactActions}>
        <button className={s.compactSecondary} onClick={()=>{setShowCreate(true);setShowExpense(false);setEditingId(null);}}><Plus size={15}/> Create group</button>
        <button className={s.compactSecondary} onClick={()=>setJoinVisible(v=>!v)}><Link2 size={15}/> Join group</button>
        {group && !homeVisible && <>
          <button className={s.compactSecondary} onClick={()=>void refreshGroup()} disabled={busy} title="Refresh group data" aria-label="Refresh group"><RefreshCw size={15}/></button>
          <button className={s.compactPrimary} onClick={startExpense}><Plus size={15}/> Add expense</button>
        </>}
      </div>
    }/>

    {joinVisible && <form className={s.joinManual} onSubmit={e=>{e.preventDefault();void joinGroup();}}>
      <label>Have an invite link or code?<input aria-label="Invitation link or code" placeholder="Paste the invite link or code" value={inviteCode} onChange={e=>{const raw=e.target.value.trim();try{const u=new URL(raw);setInviteCode(u.searchParams.get('invite')||raw);}catch{setInviteCode(raw);}}}/></label>
      <button className={s.primary} disabled={!inviteCode.trim()||busy} type="submit"><UserPlus size={15}/> Join group</button>
    </form>}
    {inviteCode && <div className={s.joinBanner}><div><strong>You've been invited to a G Split group</strong><span>Sign in with your own GInfinity account to claim your member slot. Invite links work once and expire after 7 days.</span></div><button className={s.primary} disabled={busy} onClick={()=>void joinGroup()}><UsersRound size={15}/> Join group</button><button className={s.iconButton} aria-label="Dismiss invitation" onClick={()=>{setInviteCode('');window.history.replaceState({},'', '/g-suite/split');}}><X size={15}/></button></div>}
    {error && <div className={s.error} role="alert"><X size={16}/><span>{error}</span><button type="button" onClick={()=>setError("")} aria-label="Dismiss error"><X size={15}/></button></div>}
    {success && <div className={s.success} role="status"><CheckCircle2 size={17}/><span className={s.successMessage}>{success}</span><button type="button" className={s.successClose} aria-label="Dismiss notification" title="Dismiss notification" onClick={()=>setSuccess("")}><X size={15}/></button></div>}
    {shareLink && <div className={s.shareBanner}><Link2 size={16}/><input readOnly aria-label="Invite link" value={shareLink} onFocus={e=>e.target.select()}/><button type="button" className={s.secondary} onClick={()=>void navigator.clipboard?.writeText(shareLink)}><Copy size={14}/> Copy</button><button type="button" aria-label="Dismiss link" className={s.iconButton} onClick={()=>setShareLink('')}><X size={14}/></button></div>}

    {loading ? <div className={s.loading}><LoaderCircle size={21} className={s.spin}/> Loading your private split groups…</div> : <>
      {!homeVisible && <div className={s.overview}>
        <div className={s.metric}><div className={s.metricHeader}><Wallet size={16}/> Total group spending</div><strong>{money(group?.total_expenses || "0")}</strong><span>Recorded in this group, not posted to your ledger</span></div>
        <div className={s.metric}><div className={s.metricHeader}><ArrowDownLeft size={16}/> You&apos;re owed</div><strong>{money(Math.max(ownBalance,0))}</strong><span>{ownBalance > 0 ? "Others can repay you" : "Nothing owed to you right now"}</span></div>
        <div className={s.metric}><div className={s.metricHeader}><ArrowUpRight size={16}/> You owe</div><strong>{money(Math.max(-ownBalance,0))}</strong><span>{ownBalance < 0 ? "You can settle up" : "You're all caught up"}</span></div>
      </div>}

      <div className={homeVisible?s.homeColumns:s.groupColumns}>
        {homeVisible && <aside className={s.left}>
          <section className={s.panel}>
            <div className={s.panelHeading}><div><span className={s.kicker}>YOUR CIRCLES</span><h2>Groups</h2></div><button className={s.iconButton} onClick={()=>{setShowCreate(true);setShowExpense(false);setEditingId(null);}} title="Create a group" aria-label="Create a group"><Plus size={18}/></button></div>
            {groups.length === 0 && <p className={s.emptySmall}>No groups yet. Create one for a dinner, trip, or shared apartment.</p>}
            <label className={s.groupSearch}><Search size={14}/><input value={groupSearch} onChange={e=>setGroupSearch(e.target.value)} placeholder="Find a group" aria-label="Search groups" /></label>
            <div className={s.groupList}>
              {groups.filter(g=>g.name.toLowerCase().includes(groupSearch.toLowerCase())).map(g=><button key={g.id} disabled={busy} onClick={()=>void changeGroup(g.id)} className={`${s.groupRow} ${selected === g.id ? s.groupSelected : ""}`} aria-pressed={selected===g.id}>
                <span className={s.avatar}><UsersRound size={18}/></span><span className={s.groupText}><strong>{g.name}</strong></span><ChevronRight size={16}/>
              </button>)}
            </div>
          </section>
          {false && <section className={s.panel}>
            <div className={s.panelHeading}><div><h2>People <span className={s.count}>{group?.members.length || 0}</span></h2></div><button className={s.iconButton} type="button" aria-label="Manage people" disabled={!group} onClick={()=>setShowMembers(true)}><UserPlus size={17}/></button></div>
            <div className={s.peopleScroll}>
              {group ? group.members.map(m=><button type="button" key={m.id} className={s.peopleRow} onClick={()=>setSelectedMemberId(m.id)}>
                <span className={s.personSymbol}>{m.name.trim().slice(0,1).toUpperCase() || '?'}</span>
                <span className={s.peopleRowInfo}><strong>{m.name}{m.is_self?' (you)':''}</strong><small>{m.is_linked?'Connected member':'Awaiting invitation'}</small></span>
                <ChevronRight size={14}/>
              </button>) : <p className={s.emptySmall}>Select a group to view its members.</p>}
            </div>
            {group?.is_owner && <button type="button" className={s.peopleManage} onClick={()=>setShowMembers(true)}><UserPlus size={14}/> Add or invite member</button>}
          </section>}
        </aside>}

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

          {homeVisible && !showCreate && <section className={s.panel}>
            <div className={s.panelHeading}><div><span className={s.kicker}>ALL YOUR SHARED FINANCES</span><h2>Split Bills</h2><p>Choose a group on the left, create a new group, or join using an invitation.</p></div></div>
            <p className={s.emptySmall}>All expenses, settlements, receipts, group conversations and activity stay inside their groups.</p>
          </section>}
          {!homeVisible && group && <>
            <section className={s.panel}>
              <div className={s.panelHeading}><div><button className={s.backToGroups} type="button" onClick={()=>{setHomeVisible(true);setShowExpense(false);setShowCreate(false);setActiveTab('expenses');}}><ArrowLeft size={14}/> All groups</button><h2>{group.name}</h2><p>{group.members.length} {countWords(group.members.length)} in this group</p></div></div>
              <div className={s.groupTools}>
                {group.is_owner && <button type="button" className={s.secondary} onClick={()=>{setEditGroupName(group.name);setShowEditGroup(true);}}><Pencil size={14}/> Edit group</button>}
              </div>
              <div className={s.workspaceTabs} role="tablist" aria-label="Group workspace">
                <button type="button" role="tab" aria-selected={activeTab==='expenses'} className={activeTab==='expenses'?s.workspaceTabActive:s.workspaceTab} onClick={()=>setActiveTab('expenses')}><Receipt size={15}/> Expenses</button>
                <button type="button" role="tab" aria-selected={activeTab==='members'} className={activeTab==='members'?s.workspaceTabActive:s.workspaceTab} onClick={()=>setActiveTab('members')}><UsersRound size={15}/> Members</button>
                <button type="button" role="tab" aria-selected={activeTab==='settle'} className={activeTab==='settle'?s.workspaceTabActive:s.workspaceTab} onClick={()=>setActiveTab('settle')}><ArrowRight size={15}/> Settle</button>
                <button type="button" role="tab" aria-selected={activeTab==='inbox'} className={activeTab==='inbox'?s.workspaceTabActive:s.workspaceTab} onClick={()=>setActiveTab('inbox')}><MessageCircle size={15}/> Inbox {chatUnread>0 && <span className={s.unreadPill}>{chatUnread>99?'99+':chatUnread}</span>}</button>
                <button type="button" role="tab" aria-selected={activeTab==='activity'} className={activeTab==='activity'?s.workspaceTabActive:s.workspaceTab} onClick={()=>setActiveTab('activity')}><History size={15}/> Activity {Boolean(group.unread_count) && <span className={s.unreadPill}>{group.unread_count}</span>}</button>
              </div>
              {activeTab==='expenses' && <>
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
                <label className={s.sharesToggle}><input type="checkbox" checked={shareWeights} onChange={e=>{setShareWeights(e.target.checked);if(e.target.checked){setExpense(v=>({...v,method:'percentage'}));setWeights(Object.fromEntries(group.members.map(m=>[m.id,'1'])));}else{selectMethod('equal');}}}/> Split by shares (weights)</label>
                {shareWeights && <p className={s.sumNotice}>Weighted shares are converted to percentages for your existing backend. Example: 2 shares versus 1 share means a 2:1 split.</p>}
                <div className={s.shares}>
                  {group.members.map(m=><div key={m.id} className={s.shareRow}>
                    <span>{m.name}{m.is_self?" (you)":""}</span>
                    {shareWeights?<div className={s.shareInput}><span>shares</span><input type="number" min="0" step="1" value={weights[m.id]??'1'} onChange={e=>setWeights(v=>({...v,[m.id]:e.target.value}))} aria-label={`${m.name} shares`}/></div>:expense.method==="equal"?<strong>{money(computedShares[m.id]||0)}</strong>:<div className={s.shareInput}><span>{expense.method==="percentage"?"%":"$"}</span><input type="number" min="0" step="0.01" required value={shares[m.id]??""} onChange={e=>setShares(v=>({...v,[m.id]:e.target.value}))} aria-label={`${m.name} ${expense.method==='percentage'?'percentage':'amount'}`}/></div>}
                  </div>)}
                </div>
                {expense.method!=="equal" && !shareWeights && <div className={s.sumNotice}>
                  {expense.method==="percentage"?`Percentage total: ${enteredSum.toFixed(2)}% (must be 100%)`:`Allocated: ${money(enteredSum)} of ${money(expense.amount||0)}`}
                </div>}
                <div className={s.formFoot}><div><ShieldCheck size={15}/> Saved only to G Split — no new bank transaction.</div><button disabled={busy || previewLoading || !moneyOrBlank(expense.amount) || (!shareWeights && expense.method === "percentage" && Math.abs(enteredSum-100) > .001) || (!shareWeights && expense.method === "custom" && Math.abs(enteredSum-Number(expense.amount)) > .001) || (shareWeights && group.members.reduce((total,m)=>total+Math.max(0,Number(weights[m.id]||0)),0) <= 0)} className={s.primary}>{busy?<LoaderCircle size={17} className={s.spin}/>:<Check size={17}/>} {editingId ? "Save changes" : "Save expense"}</button></div>
              </form>}
              <div className={s.activityHeader}><h3>Shared expenses <span className={s.count}>{group.expenses.length}</span></h3><span>Latest first</span></div>
              {group.expenses.length===0?<div className={s.emptyActivity}><CircleDollarSign size={28}/><strong>No expenses yet</strong><p>Add the first bill and we&apos;ll calculate everyone&apos;s share.</p></div>:
                <div className={s.expenseList}>{group.expenses.map(item=><div className={s.expenseRow} key={item.id}>
                  <div className={s.expenseIcon}>{item.receipt_id?<FileText size={18}/>:<CreditCard size={18}/>}</div>
                  <div className={s.expenseInfo}><strong>{item.title} {item.edited_at && <span className={s.editedBadge} title={`Edited ${new Date(item.edited_at).toLocaleString()}`}>Edited · {item.edited_by || 'A member'}</span>}</strong><span>{item.spent_on} · Paid by {nameOf(item.paid_by_id)} · {item.method=== "percentage"?"Percentage":item.method==="custom"?"Custom":"Equal"} split</span><div className={s.expenseShares}>{item.shares.map(sh=><small key={sh.member_id}>{nameOf(sh.member_id)}: {money(sh.amount)}</small>)}</div></div>
                  <div className={s.expenseValue}><strong>{money(item.amount)}</strong>{item.has_group_receipt && <button type="button" className={s.viewReceipt} title="Download shared receipt" aria-label={`View receipt for ${item.title}`} onClick={()=>void viewReceipt(item)}><Download size={13}/> Receipt</button>}<button className={s.editButton} disabled={busy} type="button" title="Edit this expense" aria-label={`Edit ${item.title}`} onClick={()=>startEdit(item)}><Pencil size={15}/></button><button disabled={busy} type="button" title="Delete this expense" aria-label={`Delete ${item.title}`} onClick={()=>void removeExpense(item.id)}><Trash2 size={15}/></button></div>
                </div>)}</div>}
              </>}
            </section>
            {activeTab==='members' && <section className={s.panel}>
              <div className={s.panelHeading}><div><h2>Group members</h2><p>Invite links and member status</p></div>{group.is_owner&&<button type="button" className={s.secondary} onClick={()=>setShowMembers(true)}><UserPlus size={14}/> Add member</button>}</div>
              <div className={s.people}>{group.members.map(m=><div key={m.id} className={s.person}>
                <div className={s.personSymbol}>{m.name.charAt(0).toUpperCase()}</div>
                <div className={s.personName}><strong>{m.name}</strong><small>{m.is_self?'You':m.is_linked?'Connected':'Invitation pending'}</small></div>
                {group.is_owner&&!m.is_linked&&!m.is_self&&<button type="button" className={s.inviteButton} disabled={busy} onClick={()=>void inviteMember(m.id)}><Link2 size={14}/> Link</button>}
              </div>)}</div>
              {shareLink&&<div className={s.modalLink}><input readOnly value={shareLink} aria-label="Invitation link"/><button type="button" className={s.secondary} onClick={()=>void navigator.clipboard?.writeText(shareLink)}><Copy size={14}/> Copy</button></div>}
              <p className={s.footnote}><ShieldCheck size={13}/> A new user opens the invite link or uses Join group on the Split Bills screen, then signs in to claim their spot.</p>
            </section>}
            {activeTab==='settle' && <section className={s.panel}>
              <div className={s.panelHeading}><div><span className={s.kicker}>CLOSE THE LOOP</span><h2>Settle up</h2><p>Suggested payments based on everyone&apos;s net share.</p></div><span className={s.count}>{group.suggestions.length} open</span></div>
              <form className={s.manualSettlement} onSubmit={e=>void recordManualSettlement(e)}>
                <label>Settle with
                  <select value={settleMemberId ?? ''} onChange={e=>{const id=Number(e.target.value);setSettleMemberId(id||null);const suggested=group.suggestions.find(s=>(s.from_member_id===id&&s.to_member_id===self?.id)||(s.from_member_id===self?.id&&s.to_member_id===id));setSettleDirection(suggested?.from_member_id===id?'receive':'pay');setSettleAmount(suggested?String(suggested.amount):'');}} required>
                    <option value="">Select a member</option>
                    {group.members.filter(m=>!m.is_self).map(m=><option value={m.id} key={m.id}>{m.name}</option>)}
                  </select>
                </label>
                {settleMemberId!==null&&<div className={s.paymentDirections}>
                  <label><input type="radio" checked={settleDirection==='pay'} onChange={()=>setSettleDirection('pay')}/> I paid {nameOf(settleMemberId)}</label>
                  <label><input type="radio" checked={settleDirection==='receive'} onChange={()=>setSettleDirection('receive')}/> {nameOf(settleMemberId)} paid me</label>
                </div>}
                <label>Amount ($)<input type="number" min="0.01" step="0.01" value={settleAmount} onChange={e=>setSettleAmount(e.target.value)} placeholder="0.00" required/></label>
                <button type="submit" className={s.primary} disabled={busy||!settleMemberId||!(Number(settleAmount)>0)}>Record settlement</button>
                <p className={s.footnote}>Partial payments are allowed. To correct a recorded settlement, undo it below and record the corrected amount; both actions stay in the activity history.</p>
              </form>
              {group.suggestions.length===0?<div className={s.settled}><CheckCircle2 size={17}/><strong>Everyone is settled.</strong></div>:<div className={s.settlementList}>{group.suggestions.map((item,i)=><div key={`${item.from_member_id}-${item.to_member_id}-${i}`} className={s.settleRow}>
                <div className={s.settleFlow}><span className={s.personSymbol}>{nameOf(item.from_member_id).charAt(0).toUpperCase()}</span><div><strong>{nameOf(item.from_member_id)} <ArrowRight size={13}/> {nameOf(item.to_member_id)}</strong><small>Suggested repayment</small></div></div>
                <strong>{money(item.amount)}</strong><button type="button" className={s.secondary} disabled={busy} onClick={()=>void settle(item)}><Check size={14}/> Mark paid</button>
              </div>)}</div>}
              {group.settlements.length>0 && <div className={s.paidHistory}><h3>Payment history</h3>{group.settlements.map(payment=><div className={s.paymentRow} key={payment.id}><div><strong>{nameOf(payment.from_member_id)} paid {nameOf(payment.to_member_id)}</strong><span>{payment.settled_on} · {money(payment.amount)}</span></div><button title="Undo or correct repayment" aria-label="Undo or correct repayment" type="button" disabled={busy} onClick={()=>void undoSettlement(payment.id)}><X size={15}/></button></div>)}</div>}
              <p className={s.footnote}><ShieldCheck size={13}/> Mark paid only after money changes hands. GInfinity tracks repayments; it does not transfer money.</p>
            </section>}
            {activeTab==='expenses' && <div className={s.bottomActions}><Link href="/g-suite/receipts"><Receipt size={15}/> Open Smart Receipts <ArrowRight size={14}/></Link></div>}
            {activeTab==='inbox' && <section className={s.panel}>
              <div className={s.chatTitle}><div><h3>Group Inbox</h3><p>Only linked members of {group.name} can read or send messages.</p></div><span className={s.count}>{group.members.filter(m=>m.is_linked).length} connected</span></div>
              {chatError && <div role="alert" className={s.chatError}>{chatError}</div>}
              <div className={s.chatScroll} ref={chatScroll} role="log" aria-label="Group conversation" aria-live="off">
                {chatHasOlder && <button className={s.olderButton} type="button" onClick={()=>void loadOlderChat()} disabled={chatOlderLoading}>{chatOlderLoading?'Loading…':'Load older messages'}</button>}
                {chatLoading && !chatMessages.length && <p className={s.chatBlank}>Loading group messages…</p>}
                {!chatLoading && !chatMessages.length && <div className={s.chatBlank}><MessageCircle size={23}/><strong>No messages yet</strong><span>Start a private conversation with your group.</span></div>}
                {chatMessages.map(m=><div key={m.id} className={`${s.chatLine} ${m.mine?s.chatMine:''}`}>
                  <div className={s.chatBubble}><div className={s.chatMeta}><strong>{m.mine?'You':m.sender_name}</strong><time dateTime={m.created_at}>{new Date(m.created_at).toLocaleString()}</time></div><p>{m.body}</p></div>
                </div>)}
              </div>
              <form onSubmit={e=>void sendChatMessage(e)} className={s.chatComposer}>
                <input aria-label="Message your group" value={chatDraft} onChange={e=>setChatDraft(e.target.value)} maxLength={1500} placeholder="Message your group…" disabled={chatSending}/>
                <button className={s.compactPrimary} type="submit" disabled={!chatDraft.trim() || chatSending} aria-label="Send message"><Send size={17}/></button>
              </form>
              <p className={s.chatHint}>Messages stay inside this group. Only linked GInfinity members can participate; the chat does not move money.</p>
            </section>}
            {activeTab==='activity' && <section className={s.panel}>
              <div className={s.chatTitle}>
                <div>
                  <h3>Group Activity {Boolean(group.unread_count) && <span className={s.unreadPill}>{group.unread_count}</span>}</h3>
                  <p>New notifications for you. The shared activity log stays intact.</p>
                </div>
                <button type="button" className={s.secondary} disabled={busy || !(group.unread_count ?? 0)} onClick={()=>void clearActivityNotifications()}><CheckCheck size={14}/> Clear notifications</button>
              </div>
              <div className={`${s.activityScroll} ${s.activityNotificationScroll}`} aria-live="polite">
                {(group.notifications || []).length
                  ? (group.notifications || []).map(n=><div key={n.id} className={s.notificationRow}><strong>{n.summary}</strong><span>{n.actor} · {new Date(n.at).toLocaleString()}</span></div>)
                  : <div className={s.activityCaughtUp}><CheckCircle2 size={23}/><strong>You're all caught up</strong><span>New changes in this group will appear here.</span></div>}
              </div>
              <details className={s.activityAuditDetails}>
                <summary><History size={15}/> View full history <span>{(group.activity || []).length} recorded changes</span></summary>
                <div className={s.activityAuditScroll}>
                  {(group.activity || []).length
                    ? (group.activity || []).map(a=><div key={a.id} className={s.notificationRow}><strong>{a.summary}</strong><span>{a.actor} · {new Date(a.at).toLocaleString()}</span>{a.action==='expense_edited' && <small>{describeChanges(a)}</small>}</div>)
                    : <p className={s.emptySmall}>No group changes recorded yet.</p>}
                </div>
                <p className={s.activityAuditHint}>Group expense, repayment and membership history cannot be cleared. Other members keep their own notification preferences.</p>
              </details>
            </section>}
          </>}
        </div>
      </div>
    </>}
    {group && selectedMemberId!==null && (()=>{const member=group.members.find(m=>m.id===selectedMemberId);return member ? <div className={s.modalBackdrop} role="presentation"><div role="dialog" aria-modal="true" aria-labelledby="split-profile-title" className={s.compactModal}>
      <div className={s.modalHeading}><h2 id="split-profile-title">Member details</h2><button type="button" className={s.iconButton} onClick={()=>setSelectedMemberId(null)} aria-label="Close member details"><X size={18}/></button></div>
      <div className={s.profileHeading}><div className={s.personSymbol}>{member.name.slice(0,1).toUpperCase()}</div><div><strong>{member.name}</strong><p>{member.is_self?'You':member.is_linked?'Connected GInfinity member':'Not yet linked to a GInfinity account'}</p></div></div>
      <div className={s.profileBalance}><span>Group balance</span><strong>{money(member.balance)}</strong></div>
      <p className={s.modalHelp}>A positive balance means this member is owed money; a negative balance means they owe. Chat access requires a linked account.</p>
      {group.is_owner && !member.is_linked && <button type="button" className={s.secondary} disabled={busy} onClick={()=>{setSelectedMemberId(null);void inviteMember(member.id);}}><Link2 size={15}/> Create invite link</button>}
    </div></div> : null;})()}
    {group && showMembers && <div className={s.modalBackdrop} role="presentation">
      <div role="dialog" aria-modal="true" aria-labelledby="split-members-title" className={s.compactModal}>
        <div className={s.modalHeading}><h2 id="split-members-title">Members & invitations</h2><button type="button" className={s.iconButton} aria-label="Close members" onClick={()=>setShowMembers(false)}><X size={18}/></button></div>
        <div className={s.people}>
          {group.members.map((m,i)=><div key={m.id} className={s.person}>
            <div className={s.personSymbol}>{m.name.trim().charAt(0).toUpperCase()||"?"}</div>
            <div className={s.personName}><strong>{m.name}</strong><small>{m.is_self?"You":m.is_linked?"Connected":`Not linked · Member ${i+1}`}</small></div>
            {group.is_owner && !m.is_linked && <button type="button" className={s.inviteButton} disabled={busy} onClick={()=>void inviteMember(m.id)}><Link2 size={13}/> Invite link</button>}
            {group.is_owner && m.is_linked && !m.is_self && <button type="button" className={s.inviteButton} disabled={busy} onClick={()=>void disconnectMember(m.id,m.name)}>Disconnect</button>}
          </div>)}
        </div>
        {group.is_owner && <form onSubmit={addPerson} className={s.addMember}><input value={newPerson} onChange={e=>setNewPerson(e.target.value)} placeholder="Member name" maxLength={80} required aria-label="Member name"/><button type="submit" disabled={busy || group.members.length>=25} aria-label="Add member"><Plus size={18}/></button></form>}
        <p className={s.modalHelp}>Choose Invite link beside an unlinked member to create a private, single-use seven-day invitation. Everyone must use this GInfinity server.</p>
        {shareLink && <div className={s.modalLink}><input readOnly value={shareLink} aria-label="Shareable invitation"/><button type="button" className={s.secondary} onClick={()=>void navigator.clipboard?.writeText(shareLink)}><Copy size={14}/> Copy</button></div>}
      </div>
    </div>}
    {group && showEditGroup && group.is_owner && <div className={s.modalBackdrop} role="presentation">
      <div role="dialog" aria-modal="true" aria-labelledby="split-edit-title" className={s.compactModal}>
        <div className={s.modalHeading}><h2 id="split-edit-title">Edit group</h2><button type="button" className={s.iconButton} aria-label="Close edit group" onClick={()=>setShowEditGroup(false)}><X size={18}/></button></div>
        <form onSubmit={updateGroupName} className={s.form}><label>Group name<input maxLength={100} required value={editGroupName} onChange={e=>setEditGroupName(e.target.value)}/></label><button className={s.primary} disabled={busy||!editGroupName.trim()} type="submit"><Check size={15}/> Save group</button></form>
        {error && <p className={s.modalError} role="alert">{error}</p>}
        <div className={s.modalDanger}><button type="button" disabled={busy} className={s.dangerButton} onClick={()=>void deleteGroup()}><Trash2 size={15}/> Delete group</button><p>Only empty groups without recorded expenses, repayments or connected members can be deleted. Existing financial records cannot be silently erased.</p></div>
      </div>
    </div>}
  </div>;
}
