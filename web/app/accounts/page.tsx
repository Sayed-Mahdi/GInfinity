"use client";

import { ArrowLeftRight, Archive, Check, RotateCcw, ChevronLeft, ChevronRight, Layers3, Pencil, Plus, ShieldCheck, Trash2, Wallet, X, RefreshCw, Unlink, Landmark } from "lucide-react";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { api, request } from "@/lib/api";
import { PlaidConnections, type PlaidSnapshot } from "@/components/plaid-connections";
import Link from "next/link";
import { AccountIdentityIcon } from "@/components/financial-identity";
import { dateToday, shortDate, usd } from "@/lib/format";
import type { Account, AccountType, Transfer } from "@/lib/types";
import { ErrorBanner, Loading } from "@/components/ui";
import styles from "./accounts.module.css";

export default function AccountsPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [plaid, setPlaid] = useState<PlaidSnapshot | null>(null);
  const [bankRefresh, setBankRefresh] = useState(0);
  const [bankBusy, setBankBusy] = useState<number | null>(null);
  const [filter, setFilter] = useState<"all" | "linked" | "manual">("all");
  const rail = useRef<HTMLDivElement>(null);
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(0);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [archivedIds, setArchivedIds] = useState<number[]>([]);
  const [showArchived, setShowArchived] = useState(false);
  const [lifecycleMode, setLifecycleMode] = useState<"none" | "choice" | "delete">("none");
  const [impact, setImpact] = useState<{name:string;transaction_count:number;transfer_count:number;import_count:number;affected_accounts:{id:number;name:string;transfers:number}[]} | null>(null);
  const [deleteText, setDeleteText] = useState("");
  const [name, setName] = useState("");
  const [type, setType] = useState<AccountType>("checking");
  const [opening, setOpening] = useState("0.00");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [amount, setAmount] = useState("");
  const [transferDate, setTransferDate] = useState("");
  const [description, setDescription] = useState("");

  const accountDialog = useRef<HTMLDialogElement>(null);
  const transferDialog = useRef<HTMLDialogElement>(null);

  useEffect(() => { setTransferDate(dateToday()); }, []);
  const reload = useCallback(() => setTick(n => n + 1), []);
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([api.accounts(), api.transfers(), request<{archived_ids:number[]}>('/api/account-lifecycle/archived')])
      .then(([a, t, state]) => { if (!cancelled) { setAccounts(a); setTransfers(t); setArchivedIds(state.archived_ids); setError(""); } })
      .catch(e => { if (!cancelled) setError(e.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [tick]);

  // V2.18: source isolation is intentional. Sandbox data never contributes to the
  // recorded/manual balance or a combined financial total.
  const activeManualAccounts = accounts.filter(a => !archivedIds.includes(a.id));
  const archivedManualAccounts = accounts.filter(a => archivedIds.includes(a.id));
  const manualTotal = activeManualAccounts.reduce((sum, a) => sum + Number(a.balance), 0);
  const connections = plaid?.connections ?? [];
  const bankAccounts = connections.flatMap(c => c.accounts.map(a => ({...a, institution:c.institution, connectionId:c.id, environment:c.environment})));
  const anyTestBank = connections.some(c => c.environment !== "production");
  const countedLinked = bankAccounts.filter(a => a.include_in_totals).length;
  const usdLinked = bankAccounts.filter(a => a.currency === "USD" && a.current_balance !== null && Number.isFinite(Number(a.current_balance)));
  // Plaid reports credit-card and loan balances as the amount owed, so they reduce the total.
  const owed = (type: string) => type === "credit" || type === "loan";
  const sandboxTotal = usdLinked.reduce((sum, a) => sum + (owed(a.type) ? -1 : 1) * Number(a.current_balance), 0);
  const latestCheck = connections.map(c => c.last_checked_at).filter((v): v is string => Boolean(v)).sort().at(-1);
  const currency = (value: string | null, code: string) => {
    if (value === null || !Number.isFinite(Number(value))) return "Unavailable";
    try { return new Intl.NumberFormat("en-US", {style:"currency", currency:code}).format(Number(value)); }
    catch { return `${value} ${code}`; }
  };
  const manualCards = activeManualAccounts.map(a => ({
    key:`manual-${a.id}`, source:"manual" as const, name:a.name, amount:usd(a.balance),
    detail:`${a.account_type.charAt(0).toUpperCase()}${a.account_type.slice(1)} · Manually tracked`,
    secondaryDetail:`Opening balance ${usd(a.opening_balance)}`,
    institution:a.name, account:a, archived:false,
  }));
  const archivedCards = archivedManualAccounts.map(a => ({
    key:`archived-${a.id}`, source:"manual" as const, name:a.name, amount:usd(a.balance),
    detail:`${a.account_type.charAt(0).toUpperCase()}${a.account_type.slice(1)} · Archived`,
    secondaryDetail:"Historical records retained", institution:a.name, account:a, archived:true,
  }));
  const linkedCards = bankAccounts.map(a => ({
    key:`linked-${a.id}`, source:"linked" as const, name:a.name,
    amount:currency(a.current_balance, a.currency),
    detail:`${a.institution}${a.mask ? ` · •••• ${a.mask}` : ""}`,
    secondaryDetail: a.include_in_totals ? "Counted in your totals" : "Not counted in your totals",
    institution:a.institution, connectionId:a.connectionId, archived:false,
    accountId:a.id, counted:a.include_in_totals, test:a.environment !== "production",
  }));
  const hasManual = manualCards.length > 0;
  const hasLinked = linkedCards.length > 0;
  const hasBoth = hasManual && hasLinked;
  const allCards = [...manualCards, ...linkedCards];
  const visibleFilter = hasBoth ? filter : hasManual ? "manual" : "linked";
  const shownCards = showArchived ? archivedCards : visibleFilter === "manual" ? manualCards : visibleFilter === "linked" ? linkedCards : allCards;
  const [activity, setActivity] = useState<"bank" | "manual">("bank");
  const activitySource = hasBoth ? activity : hasManual ? "manual" : "bank";
  const scrollAccounts = (direction: -1 | 1) => {
    const el = rail.current;
    if (el) el.scrollBy({left:direction * Math.max(260, el.clientWidth * .75), behavior:"smooth"});
  };
  async function setCounted(accountId: number, name: string, counted: boolean) {
    setBankBusy(accountId); setNotice("");
    try {
      await request(`/api/plaid/accounts/${accountId}`, {method:"PATCH", body: JSON.stringify({include_in_totals: counted})});
      setNotice(counted ? `${name} now counts in Overview, Budgets, Analytics and G AI.` : `${name} no longer counts in your totals. Its transactions are still listed for reference.`);
      setBankRefresh(n => n + 1);
    } catch (e) { setNotice((e as Error).message); }
    finally { setBankBusy(null); }
  }
  async function syncBank(connectionId: number) {
    if (bankBusy !== null) return;
    setBankBusy(connectionId); setError(""); setNotice("");
    try {
      const result = await request<{message:string}>(`/api/plaid/connections/${connectionId}/sync`, {method:"POST"});
      setBankRefresh(v => v + 1);
      setNotice(result.message || "Sandbox bank data refreshed.");
    } catch (e) { setError((e as Error).message); }
    finally { setBankBusy(null); }
  }
  async function disconnectBank(connectionId: number, institution: string) {
    if (bankBusy !== null) return;
    if (!window.confirm(`Disconnect ${institution} test bank? All accounts under this test-bank connection will disappear from the preview. Your manually recorded accounts and transactions will be preserved.`)) return;
    setBankBusy(connectionId); setError(""); setNotice("");
    try {
      await request(`/api/plaid/connections/${connectionId}`, {method:"DELETE"});
      setBankRefresh(v => v + 1);
      setNotice("Test bank disconnected. Manual accounts were not changed.");
    } catch (e) { setError((e as Error).message); }
    finally { setBankBusy(null); }
  }

  function openCreateAccount() {
    setLifecycleMode("none"); setImpact(null); setDeleteText("");
    setEditingAccount(null);
    setName("");
    setType("checking");
    setOpening("0.00");
    openDialog(accountDialog.current);
  }
  function openEditAccount(account: Account) {
    setLifecycleMode("none"); setImpact(null); setDeleteText("");
    setEditingAccount(account);
    setName(account.name);
    setType(account.account_type);
    setOpening(String(account.opening_balance));
    openDialog(accountDialog.current);
  }
  const openDialog = (dialog: HTMLDialogElement | null) => {
    setNotice("");
    setFormError("");
    if (dialog && !dialog.open) dialog.showModal();
  };

  async function saveAccount(event: FormEvent) {
    event.preventDefault();
    setFormError("");
    setBusy(true);
    try {
      if (!name.trim()) throw new Error("Enter an account name.");
      if (editingAccount) {
        await api.updateAccount(editingAccount.id, {
          name: name.trim(), account_type: type,
          ...(!editingAccount.has_activity ? {opening_balance: opening} : {}),
        });
      } else {
        await api.createAccount({ name: name.trim(), account_type: type, currency: "USD", opening_balance: opening });
      }
      setName("");
      setType("checking");
      setOpening("0.00");
      accountDialog.current?.close();
      setNotice(editingAccount ? "Account updated." : "Account created.");
      setEditingAccount(null);
      reload();
    } catch (e) { setFormError((e as Error).message); }
    finally { setBusy(false); }
  }

  async function openAccountManagement() {
    if (!editingAccount || busy) return;
    setLifecycleMode("choice"); setImpact(null); setDeleteText(""); setFormError("");
    try {
      const result = await request<{name:string;transaction_count:number;transfer_count:number;import_count:number;affected_accounts:{id:number;name:string;transfers:number}[]}>(`/api/account-lifecycle/${editingAccount.id}/impact`);
      setImpact(result);
    } catch (e) { setFormError((e as Error).message); }
  }
  async function archiveAccount() {
    if (!editingAccount || busy) return;
    setBusy(true); setFormError("");
    try {
      await request(`/api/account-lifecycle/${editingAccount.id}/archive`, {method:"POST"});
      accountDialog.current?.close(); setLifecycleMode("none"); setEditingAccount(null);
      setNotice("Account archived. Its transactions and transfers are preserved. Restore it from Archived accounts.");
      reload();
    } catch (e) { setFormError((e as Error).message); }
    finally { setBusy(false); }
  }
  async function restoreAccount(accountId: number) {
    if (busy) return;
    setBusy(true); setError("");
    try {
      await request(`/api/account-lifecycle/${accountId}/restore`, {method:"POST"});
      accountDialog.current?.close(); setLifecycleMode("none"); setEditingAccount(null);
      setNotice("Account restored."); reload();
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  async function permanentlyDeleteAccount() {
    if (!editingAccount || !impact || deleteText !== "DELETE" || busy) return;
    setBusy(true); setFormError("");
    try {
      await request(`/api/account-lifecycle/${editingAccount.id}/permanent`, {method:"DELETE",body:JSON.stringify({
        confirm:"DELETE", account_name:impact.name,
        transaction_count:impact.transaction_count, transfer_count:impact.transfer_count, import_count:impact.import_count,
      })});
      accountDialog.current?.close(); setEditingAccount(null); setLifecycleMode("none"); setDeleteText("");
      setNotice("Manual account permanently deleted. Related transactions and transfers were erased.");
      reload();
    } catch (e) { setFormError((e as Error).message); }
    finally { setBusy(false); }
  }

  async function createTransfer(event: FormEvent) {
    event.preventDefault();
    setFormError("");
    setBusy(true);
    try {
      if (!from || !to) throw new Error("Select both accounts.");
      if (from === to) throw new Error("Choose different source and destination accounts.");
      if (!(Number(amount) > 0)) throw new Error("Amount must be greater than zero.");
      const source = activeManualAccounts.find(a => a.id === Number(from));
      if (source && Number(amount) > Number(source.balance)) {
        throw new Error("Insufficient recorded account balance. The server does not yet enforce overdraft limits.");
      }
      await api.createTransfer({
        source_account_id: Number(from), destination_account_id: Number(to),
        amount, transfer_date: transferDate, description: description.trim() || null,
      });
      setAmount("");
      setDescription("");
      setFrom("");
      setTo("");
      transferDialog.current?.close();
      setNotice("Transfer recorded. Total combined balance is unchanged.");
      reload();
    } catch (e) { setFormError((e as Error).message); }
    finally { setBusy(false); }
  }

  return <div className={`page-stack ${styles.compactPage}`}>
    <div className={styles.toolbar}>
      <div className={styles.titleBlock}>
        <h1 className={styles.pageTitle}>Accounts</h1>
        <p>Track manual and linked accounts in one place.</p>
      </div>
      <div className={styles.actions}>
        {hasManual && <button type="button" className="secondary-button" onClick={() => openDialog(transferDialog.current)} disabled={loading || activeManualAccounts.length < 2} title="Record a transfer between manual accounts; does not move money"><ArrowLeftRight size={15}/> Record transfer</button>}
        <button type="button" className="primary-button" onClick={openCreateAccount}><Plus size={15}/> Add manually</button>
      </div>
    </div>
    {error && <ErrorBanner message={error} onRetry={reload} />}
    {notice && <div className={styles.inlineNotice} role="status">{notice}</div>}

    {(hasManual || hasLinked) && <div className={styles.summary} aria-label="Balances separated by source">
      {hasManual && <div className={styles.balanceSummary}>
        <div className={styles.summaryHeading}><span className={styles.manualDot}/> <span>Manual balance</span></div>
        <strong>{usd(manualTotal)}</strong>
        <small>{activeManualAccounts.length} manually entered {activeManualAccounts.length === 1 ? "account" : "accounts"}</small>
      </div>}
      {hasLinked && <div className={styles.balanceSummary}>
        <div className={styles.summaryHeading}><span className={styles.linkedDot}/> <span>{anyTestBank ? "Linked test balance" : "Linked balance"}</span>{anyTestBank && <span className={styles.sandboxBadge}>SANDBOX</span>}</div>
        <strong>{usdLinked.length > 0 ? usd(sandboxTotal) : "Unavailable"}</strong>
        <small>{bankAccounts.length} linked {anyTestBank ? "test " : ""}{bankAccounts.length === 1 ? "account" : "accounts"} · Credit cards and loans subtracted · {countedLinked === 0 ? "None counted in Overview" : `${countedLinked} counted in Overview`}{latestCheck ? ` · ${new Date(latestCheck).toLocaleTimeString([], {hour:"numeric", minute:"2-digit"})}` : ""}</small>
      </div>}
    </div>}

    <section className={styles.railSection} aria-labelledby="account-list-heading">
      <div className={styles.railHead}>
        <div className={styles.sectionName}>
          <h2 id="account-list-heading"><Layers3 size={16}/> {showArchived ? "Archived accounts" : "My accounts"} <span>{showArchived ? archivedCards.length : allCards.length}</span></h2>
          <p>{showArchived ? "Archived manual accounts are hidden from active balances and can be restored" : hasBoth ? "Silver dot: Manual · Green dot: Linked test bank" : hasManual ? "Accounts you update manually" : hasLinked ? "Read-only Sandbox accounts, synced from your test bank" : "Choose how to start tracking your accounts"}</p>
        </div>
        <div className={styles.railHeaderControls}>
          {archivedManualAccounts.length > 0 && <button type="button" className={showArchived ? styles.archiveToggleActive : styles.archiveToggle} onClick={() => {setShowArchived(v => !v); rail.current?.scrollTo({left:0});}}><Archive size={14}/>{showArchived ? "View active" : `Archived (${archivedManualAccounts.length})`}</button>}
          <PlaidConnections compact refreshKey={bankRefresh} onData={setPlaid}/>
        </div>
      </div>
      {hasBoth && !showArchived && <div className={styles.railTools}>
        <div className={styles.filters} role="group" aria-label="Filter account sources">
          {(["all","manual","linked"] as const).map(f => <button key={f} type="button" aria-pressed={filter === f} className={filter === f ? styles.selectedFilter : undefined} onClick={() => {setFilter(f); rail.current?.scrollTo({left:0});}}>{f === "all" ? `All (${allCards.length})` : f === "linked" ? `Linked (${linkedCards.length})` : `Manual (${manualCards.length})`}</button>)}
        </div>
        <div className={styles.railNavigation}>
          <span>{shownCards.length} shown</span>
          {shownCards.length > 1 && <div className={styles.arrows}><button type="button" className={styles.arrow} onClick={() => scrollAccounts(-1)} aria-label="Scroll accounts left"><ChevronLeft size={16}/></button><button type="button" className={styles.arrow} onClick={() => scrollAccounts(1)} aria-label="Scroll accounts right"><ChevronRight size={16}/></button></div>}
        </div>
      </div>}
      {(!hasBoth || showArchived) && shownCards.length > 4 && <div className={styles.railTools}>
        <span className={styles.accountCount}>{shownCards.length} accounts</span>
        <div className={styles.arrows}><button type="button" className={styles.arrow} onClick={() => scrollAccounts(-1)} aria-label="Scroll accounts left"><ChevronLeft size={16}/></button><button type="button" className={styles.arrow} onClick={() => scrollAccounts(1)} aria-label="Scroll accounts right"><ChevronRight size={16}/></button></div>
      </div>}
      {loading && accounts.length === 0 && !hasLinked ? <div className={styles.emptyState}><Loading/></div>
        : shownCards.length === 0 && allCards.length === 0 && !showArchived && !loading ? <div className={styles.emptyState}>
            <Landmark size={27}/>
            <strong>Start with your first account</strong>
            <p>Add a manual account or connect a test bank. You can always use both later.</p>
            <button className="secondary-button" onClick={openCreateAccount} type="button"><Plus size={15}/> Add manually</button>
          </div>
        : shownCards.length === 0 ? <div className={styles.emptyState}><p>{showArchived ? "No archived accounts." : `No ${filter === "manual" ? "manual" : "linked"} accounts here. Try another filter.`}</p></div>
        : <div className={styles.rail} ref={rail} tabIndex={0} aria-label="Accounts — scroll horizontally to see more">
          {shownCards.map(card => <article className={styles.accountTile} key={card.key}>
            <div className={styles.tileTop}>
              <span className={styles.tileIdentity}><AccountIdentityIcon name={card.institution} accountType={card.source === "manual" ? card.account.account_type : "checking"}/><strong title={card.name}>{card.name}</strong></span>
              <span className={styles.sourceTag}><i className={card.source === "linked" ? styles.linkedDot : styles.manualDot}/>{card.archived ? "Archived" : card.source === "linked" ? (card.test ? "Linked · Test" : "Linked") : "Manual"}</span>
            </div>
            <div className={styles.tileInformation}>
              <strong className={styles.tileAmount}>{card.amount}</strong>
              <span className={styles.tileMeta} title={card.detail}>{card.detail}</span>
              <span className={styles.tileSecondary} title={card.secondaryDetail}>{card.secondaryDetail}</span>
            </div>
            <div className={styles.tileFooter}>
              {card.source === "manual" ? card.archived ? <>
                <span className={styles.linkedFooterLabel}>History retained</span>
                <div className={styles.linkedActions}>
                  <button type="button" disabled={busy} className={styles.tileAction} onClick={() => void restoreAccount(card.account.id)}><RotateCcw size={13}/> Restore</button>
                  <button type="button" className={styles.tileAction} onClick={() => openEditAccount(card.account)}><Pencil size={13}/> Manage</button>
                </div>
              </> : <>
                <Link className={styles.recordLink} href="/transactions">Record transaction <ChevronRight size={13}/></Link>
                <button type="button" className={styles.tileAction} onClick={() => openEditAccount(card.account)} aria-label={`Edit ${card.name}`}><Pencil size={13}/> Edit</button>
              </> : <>
                <button type="button" className={styles.tileAction} aria-pressed={card.counted} disabled={bankBusy !== null}
                  title={card.counted ? "Stop counting this account in Overview, Budgets, Analytics and G AI" : "Count this account's transactions in Overview, Budgets, Analytics and G AI"}
                  onClick={() => void setCounted(card.accountId, card.name, !card.counted)}>{card.counted ? <><Check size={13}/> Counted</> : <><Plus size={13}/> Count in totals</>}</button>
                <div className={styles.linkedActions}>
                  <button type="button" className={styles.tileAction} disabled={bankBusy !== null} onClick={() => void syncBank(card.connectionId)} title="Refresh bank data now (it also refreshes automatically)"><RefreshCw size={13}/> Sync</button>
                  <button type="button" className={styles.tileAction} disabled={bankBusy !== null} onClick={() => void disconnectBank(card.connectionId, card.institution)} title={`Disconnect ${card.institution} Sandbox bank`} aria-label={`Disconnect ${card.institution} Sandbox bank`}><Unlink size={14}/></button>
                </div>
              </>}
            </div>
          </article>)}
        </div>}
    </section>

    {(hasManual || hasLinked || transfers.length > 0 || (plaid?.transactions.length ?? 0) > 0) && <section className={styles.activitySection} aria-labelledby="activity-heading">
      <div className={styles.activityHeader}>
        <div className={styles.sectionName}><h2 id="activity-heading"><Wallet size={16}/> Activity</h2><p>{activitySource === "bank" ? "Synced bank activity · Counted accounts also appear in Transactions, Budgets and G AI" : "Transfers between manually tracked accounts"}</p></div>
        {hasBoth && <div className={styles.filters} role="group" aria-label="Activity source">
          <button type="button" aria-pressed={activity === "bank"} className={activity === "bank" ? styles.selectedFilter : undefined} onClick={() => setActivity("bank")}>Bank activity</button>
          <button type="button" aria-pressed={activity === "manual"} className={activity === "manual" ? styles.selectedFilter : undefined} onClick={() => setActivity("manual")}>Manual transfers</button>
        </div>}
        {activitySource === "manual" && <Link href="/transactions" className={styles.viewAll}>Transactions <ChevronRight size={13}/></Link>}
      </div>
      <div className={styles.activityRows}>
        {activitySource === "manual" ? !transfers.length ? <p className={styles.noItems}>No manually recorded transfers yet.</p> : transfers.map(t => <div key={t.id} className={styles.activityRow}>
          <span className={styles.miniIcon}><ArrowLeftRight size={15}/></span>
          <div className={styles.rowText}><strong>{accounts.find(a => a.id === t.source_account_id)?.name || "Unknown"} → {accounts.find(a => a.id === t.destination_account_id)?.name || "Unknown"}</strong><small>{shortDate(t.transfer_date)}{t.description ? ` · ${t.description}` : ""}</small></div>
          <strong className={styles.rowAmount}>{usd(t.amount)}</strong>
        </div>) : !plaid?.transactions.length ? <p className={styles.noItems}>No synced bank transactions yet. They appear automatically shortly after a bank is connected, or select Sync.</p> : plaid.transactions.map(tx => <div key={tx.id} className={styles.activityRow}>
          <span className={styles.miniIcon}><Wallet size={15}/></span>
          <div className={styles.rowText}><strong>{tx.merchant_name || tx.name}</strong><small>{shortDate(tx.date)} · {tx.institution}{tx.pending ? " · Pending" : ""}</small></div>
          <strong className={`${styles.rowAmount} ${Number(tx.amount) < 0 ? styles.positive : ""}`}>{Number(tx.amount) >= 0 ? "−" : "+"}{usd(Math.abs(Number(tx.amount)))}</strong>
        </div>)}
      </div>
    </section>}
    <p className={styles.disclaimer}><ShieldCheck size={13}/> {hasLinked ? `Linked accounts are read-only and refresh automatically. Only accounts marked Counted add to Overview, Budgets and G AI${anyTestBank ? "; test-bank (Sandbox) data is sample data" : ""}. Syncing never changes your manual records, and no money is ever moved.` : "Manual balances reflect recorded activity. Recording a transfer does not move real money."}</p>

    <dialog
      ref={accountDialog}
      className={styles.dialog}
      aria-labelledby="account-dialog-title"
      onClose={() => { setFormError(""); setEditingAccount(null); setLifecycleMode("none"); setImpact(null); setDeleteText(""); }}
      onCancel={e => { if (busy) e.preventDefault(); }}
      onClick={e => { if (e.target === e.currentTarget && !busy) accountDialog.current?.close(); }}
    >
      <div className={styles.dialogContent}>
        <div className={styles.dialogHeader}>
          <div>
            <h2 id="account-dialog-title">{editingAccount ? "Edit account" : "Add account"}</h2>
            <p>{editingAccount ? "Update the account details without changing its transactions." : "Track checking, savings, or cash in USD."}</p>
          </div>
          <button type="button" className={styles.closeButton} aria-label="Close account form" onClick={() => accountDialog.current?.close()} disabled={busy}><X size={20} /></button>
        </div>
        <form className={`field-stack ${styles.modalForm}`} onSubmit={saveAccount}>
          <label>Account name<input autoFocus value={name} onChange={e => setName(e.target.value)} required maxLength={100} placeholder="e.g. Everyday Checking" /></label>
          <label>Account type<select value={type} onChange={e => setType(e.target.value as AccountType)}>
            <option value="checking">Checking</option><option value="savings">Savings</option><option value="cash">Cash</option>
          </select></label>
          <label>Opening balance (USD)<input type="number" step="0.01" value={opening} onChange={e => setOpening(e.target.value)} disabled={Boolean(editingAccount?.has_activity)} required /></label>
          {editingAccount?.has_activity && <p className={styles.fieldHelp}>This account has transaction or transfer history. Its opening balance is locked to protect recorded balances; its name and type can still be edited.</p>}
          {editingAccount && lifecycleMode !== "none" && <div className={styles.lifecyclePanel} role="group" aria-label="Manage account lifecycle">
            <strong>Manage {editingAccount.name}</strong>
            {!impact ? <p>Checking transactions, imports and linked transfer dependencies…</p> : <>
              <p>This account contains {impact.transaction_count} recorded transactions, {impact.import_count} import records and {impact.transfer_count} transfers.</p>
              {lifecycleMode === "choice" ? <div className={styles.lifecycleChoices}>
                {archivedIds.includes(editingAccount.id) ? <button type="button" className="secondary-button" disabled={busy} onClick={() => void restoreAccount(editingAccount.id)}><RotateCcw size={14}/> Restore account</button> : <button type="button" className="secondary-button" disabled={busy} onClick={() => void archiveAccount()}><Archive size={14}/> Archive account</button>}
                <p>Archive hides this account from the active account cards and active balance. Existing financial history stays in the database and can be restored.</p>
                <button type="button" className={styles.deleteButton} disabled={busy} onClick={() => setLifecycleMode("delete")}><Trash2 size={14}/> Permanently delete…</button>
              </div> : <div className={styles.permanentConfirm}>
                <strong>Permanent deletion cannot be undone</strong>
                <p>Delete the account, {impact.transaction_count} transactions, {impact.import_count} import records and {impact.transfer_count} transfers. Saved receipt files remain but can lose their transaction link.</p>
                {impact.affected_accounts.length > 0 && <p className={styles.impactWarning}><strong>Other accounts affected:</strong> {impact.affected_accounts.map(a => `${a.name} (${a.transfers} transfer${a.transfers===1?"":"s"})`).join(", ")}. Their recorded balances can change when these transfers are removed.</p>}
                <label className={styles.confirmInput}>Type DELETE to confirm<input value={deleteText} onChange={e => setDeleteText(e.target.value)} autoComplete="off" placeholder="DELETE" /></label>
                <div className={styles.lifecycleActionRow}>
                  <button type="button" className="secondary-button" disabled={busy} onClick={() => {setLifecycleMode("choice");setDeleteText("");}}>Back</button>
                  <button type="button" className={styles.confirmDeleteButton} disabled={busy || deleteText!=="DELETE"} onClick={() => void permanentlyDeleteAccount()}><Trash2 size={14}/>{busy ? "Deleting…" : "Delete permanently"}</button>
                </div>
              </div>}
            </>}
          </div>}
          {formError && <p className={styles.formError} role="alert">{formError}</p>}
          <div className={styles.modalFooter}>
            {editingAccount && lifecycleMode === "none" && <button type="button" className={styles.manageButton} disabled={busy} onClick={() => void openAccountManagement()}><Archive size={15}/> Archive or delete</button>}
            {lifecycleMode === "none" && <><button type="button" className="secondary-button" disabled={busy} onClick={() => accountDialog.current?.close()}>Cancel</button>
            <button type="submit" className="primary-button" disabled={busy}>{editingAccount ? <Pencil size={16}/> : <Plus size={16}/>} {busy ? "Saving..." : editingAccount ? "Save changes" : "Create account"}</button></>}
            {lifecycleMode !== "none" && <button type="button" className="secondary-button" disabled={busy} onClick={() => setLifecycleMode("none")}>Back to editing</button>}
          </div>
        </form>
      </div>
    </dialog>

    <dialog
      ref={transferDialog}
      className={styles.dialog}
      aria-labelledby="transfer-dialog-title"
      onClose={() => setFormError("")}
      onCancel={e => { if (busy) e.preventDefault(); }}
      onClick={e => { if (e.target === e.currentTarget && !busy) transferDialog.current?.close(); }}
    >
      <div className={styles.dialogContent}>
        <div className={styles.dialogHeader}>
          <div>
            <div className={styles.eyebrow}>ACCOUNTS</div>
            <h2 id="transfer-dialog-title">Record manual transfer</h2>
            <p>Record a transfer between two manual accounts. This does not move bank funds.</p>
          </div>
          <button type="button" className={styles.closeButton} aria-label="Close transfer money" onClick={() => transferDialog.current?.close()} disabled={busy}><X size={20} /></button>
        </div>
        <form className={`field-stack ${styles.modalForm}`} onSubmit={createTransfer}>
          <div className="form-two">
            <label>From<select autoFocus value={from} onChange={e => { setFrom(e.target.value); if (to === e.target.value) setTo(""); }} required>
              <option value="">Choose account</option>{activeManualAccounts.map(a => <option key={a.id} value={a.id}>{a.name} ({usd(a.balance)})</option>)}
            </select></label>
            <label>To<select value={to} onChange={e => setTo(e.target.value)} required>
              <option value="">Choose account</option>{activeManualAccounts.filter(a => String(a.id) !== from).map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select></label>
          </div>
          <div className="form-two">
            <label>Amount (USD)<input type="number" min="0.01" step="0.01" value={amount} onChange={e => setAmount(e.target.value)} required /></label>
            <label>Transfer date<input type="date" value={transferDate} onChange={e => setTransferDate(e.target.value)} required /></label>
          </div>
          <label>Description (optional)<input value={description} onChange={e => setDescription(e.target.value)} maxLength={500} placeholder="Savings transfer" /></label>
          {formError && <p className={styles.formError} role="alert">{formError}</p>}
          <div className={styles.modalFooter}>
            <button type="button" className="secondary-button" disabled={busy} onClick={() => transferDialog.current?.close()}>Cancel</button>
            <button type="submit" className="primary-button" disabled={busy || activeManualAccounts.length < 2}><ArrowLeftRight size={16} /> {busy ? "Saving..." : "Record transfer"}</button>
          </div>
        </form>
      </div>
    </dialog>
  </div>;
}
