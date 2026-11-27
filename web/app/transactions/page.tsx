"use client";

import { ArrowLeftRight, Check, Edit3, Eye, EyeOff, Plus, RotateCcw, Search, Tag, Trash2, X, Wallet, Landmark, ReceiptText } from "lucide-react";
import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, request } from "@/lib/api";
import { useAppearanceStyle } from "@/lib/appearance";
import { FinancialTransactionIcon } from "@/components/financial-identity";
import { dateToday, monthLabel, monthToday, shortDate, signedUsd, usd } from "@/lib/format";
import type { Account, Transaction, TransactionInput, TransactionKind, Transfer } from "@/lib/types";
import { Empty, ErrorBanner, Loading, PeriodSelect } from "@/components/ui";
import styles from "./transactions-v2211.module.css";

type KindFilter = "all" | "income" | "expense" | "transfer";
type SourceFilter = "all" | "manual" | "bank";
type BankTransaction = {
  id: number; institution: string; name: string; merchant_name: string | null;
  amount: string; date: string; pending: boolean; category: string | null;
  kind: "income" | "expense" | "refund" | "transfer"; counted: boolean; hidden: boolean;
  environment: "sandbox" | "production"; category_changed: boolean;
};
type Activity = {
  id: string; date: string; title: string; description: string;
  accountLabel: string; source: "manual" | "bank"; sourceText: string;
  kind: "income" | "expense" | "refund" | "transfer"; amount: string;
  pending?: boolean; transaction?: Transaction; archived?: boolean;
  bank?: BankTransaction; note?: string;
};
const SOURCE_TEXT: Record<string, string> = {manual: "Manual", import: "Statement import", receipt: "Receipt"};
const bankSourceText = (env?: string) => env === "production" ? "Bank" : "Test bank";
// Why a bank transaction is shown but not counted in totals.
const notCountedReason = (tx: BankTransaction) => tx.hidden ? "Hidden · not counted"
  : tx.pending ? "Pending · counted once it posts"
  : tx.kind === "transfer" ? "Transfer · not income or spending"
  : "Not counted · account switched off in Accounts";
// Exact merchant-name matches only: no category-based brand guessing or
// remote logo requests. Known artwork is downloaded to web/public at install.
// The official Uber mark is a wordmark, so its glyph contains the name itself.
const merchantMarks: {match: RegExp; label: string; file: string; tile?: string}[] = [
  {match: /^uber(?:\s|$)/i, label:"Uber", file:"uber.svg", tile:"#07090d"},
  {match: /^united(?: airlines)?(?:\s|$)/i, label:"United Airlines", file:"unitedairlines.svg"},
  {match: /^starbucks(?:\s|$)/i, label:"Starbucks", file:"starbucks.svg"},
  {match: /^mcdonald[’']?s(?:\s|$)/i, label:"McDonald's", file:"mcdonalds.svg"},
  {match: /^apple(?:\s|$)/i, label:"Apple", file:"apple.svg"},
];
function RecognizedMerchantIcon({merchant,category,kind,enhanced}: {
  merchant:string; category:string; kind:"income"|"expense"; enhanced:boolean;
}) {
  const mark=merchantMarks.find(item => item.match.test(merchant.trim()));
  const [failed, setFailed]=useState(false);
  useEffect(()=>setFailed(false),[mark?.file]);
  if (mark && !failed) return <span role="img" aria-label={`${mark.label} logo`}
    style={{display:"grid",placeItems:"center",width:28,height:28,borderRadius:7,
      background:mark.tile||"transparent",overflow:"hidden"}}>
    <img src={`/g-merchant-v2213/${mark.file}`} width={mark.file==="uber.svg"?28:23}
      height={mark.file==="uber.svg"?28:23} alt="" aria-hidden="true" loading="lazy"
      style={{display:"block",maxWidth:"100%",maxHeight:"100%",objectFit:"contain"}}
      onError={()=>setFailed(true)}/>
  </span>;
  return enhanced ? <FinancialTransactionIcon category={category} description={merchant} kind={kind}/> : <Landmark size={15}/>;
}
const blank = (today: string): TransactionInput => ({
  kind: "expense", amount: "", category: "", description: null,
  transaction_date: today, account_id: null,
});
const kinds: { value: KindFilter; label: string }[] = [
  {value:"all",label:"All activity"}, {value:"income",label:"Income"},
  {value:"expense",label:"Expenses"}, {value:"transfer",label:"Transfers"},
];

const LEDGER_LIMIT = 1000;

export default function TransactionsPage() {
  // Preserve the current GInfinity Midnight Blue transaction identity icons.
  const enhanced = useAppearanceStyle() !== "classic-silver";
  const [month, setMonth] = useState("");
  const [mounted, setMounted] = useState(false);
  const [search, setSearch] = useState("");
  const [kindFilter, setKindFilter] = useState<KindFilter>("all");
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("all");
  const [rows, setRows] = useState<Transaction[]>([]);
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  // The API returns the newest rows first; reaching the cap means older rows were left out.
  const truncated = rows.length >= LEDGER_LIMIT || transfers.length >= LEDGER_LIMIT;
  const [bankRows, setBankRows] = useState<BankTransaction[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [archivedIds, setArchivedIds] = useState<number[]>([]);
  const [archiveStatusKnown, setArchiveStatusKnown] = useState(true);
  const [bankError, setBankError] = useState("");
  const [form, setForm] = useState<TransactionInput>(blank(""));
  const [editingId, setEditingId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [formError, setFormError] = useState("");
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);
  const editor = useRef<HTMLDialogElement>(null);
  const reload = useCallback(() => setTick(n => n + 1), []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const q = params.get("q") || "";
    setSearch(q);
    setMonth("");
    setForm(blank(dateToday()));
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;
    let cancelled = false;
    setLoading(true);
    // Read-only aggregation. Transfers and Plaid transactions remain in their original tables.
    // A missing optional bank source must never conceal manually recorded activity.
    const load = async () => {
      const results = await Promise.allSettled([
        api.transactions(month, LEDGER_LIMIT), api.accounts(), api.transfers(LEDGER_LIMIT),
        request<{archived_ids:number[]}>("/api/account-lifecycle/archived"),
        request<{transactions:BankTransaction[]}>(`/api/plaid/transactions?limit=${LEDGER_LIMIT}`),
      ] as const);
      if (cancelled) return;
      const [manual, accountResult, transferResult, archivedResult, bankResult] = results;
      if (manual.status === "fulfilled") setRows(manual.value);
      else setRows([]);
      if (accountResult.status === "fulfilled") setAccounts(accountResult.value);
      else setAccounts([]);
      if (transferResult.status === "fulfilled") setTransfers(transferResult.value);
      else setTransfers([]);
      const archivedMissing = archivedResult.status === "rejected" &&
        String((archivedResult.reason as Error)?.message || "").includes("(404)");
      if (archivedResult.status === "fulfilled") setArchivedIds(archivedResult.value.archived_ids);
      else setArchivedIds([]);
      // The archive router was introduced in V2.20; older installs return 404.
      // On any other failure, disable editing until archive status is known.
      setArchiveStatusKnown(archivedResult.status === "fulfilled" || archivedMissing);
      if (bankResult.status === "fulfilled") {
        setBankRows(bankResult.value.transactions);
        setBankError("");
      } else {
        setBankRows([]);
        setBankError(`Bank activity unavailable: ${(bankResult.reason as Error)?.message || "Unknown error"}`);
      }
      const faults = [
        manual.status === "rejected" ? "Manual transactions" : "",
        accountResult.status === "rejected" ? "Account names" : "",
        transferResult.status === "rejected" ? "Manual transfers" : "",
        archivedResult.status === "rejected" && !archivedMissing ? "Archived account status" : "",
      ].filter(Boolean);
      setError(faults.length ? `Unable to load: ${faults.join(", ")}. Retry to see complete activity.` : "");
      setLoading(false);
    };
    void load();
    return () => { cancelled = true; };
  }, [month, mounted, tick]);

  const accountName = useCallback((id: number | null) => {
    if (id === null) return "Unassigned";
    const account = accounts.find(a => a.id === id);
    return account ? `${account.name}${archivedIds.includes(id) ? " (Archived)" : ""}` : `Account #${id}`;
  }, [accounts, archivedIds]);

  const activity = useMemo<Activity[]>(() => {
    const bankById = new Map(bankRows.map(b => [b.id, b]));
    const ledger: Activity[] = rows.map(tx => {
      const fromBank = tx.source === "bank";
      const bank = tx.plaid_transaction_id ? bankById.get(tx.plaid_transaction_id) : undefined;
      return {
        id: `manual-${tx.id}`, date: tx.transaction_date, title: fromBank ? (tx.description || tx.category) : tx.category,
        description: fromBank ? tx.category : (tx.description || "Manually recorded transaction"),
        accountLabel: fromBank ? (bank ? `${bank.institution}` : "Linked bank") : accountName(tx.account_id),
        source: fromBank ? "bank" : "manual",
        sourceText: fromBank ? bankSourceText(bank?.environment) : (SOURCE_TEXT[tx.source || "manual"] || "Manual") + (bank ? " · matched to bank" : ""),
        kind: tx.kind, amount: signedUsd(tx.amount, tx.kind !== "expense"),
        transaction: fromBank ? undefined : tx, bank: fromBank ? bank : undefined,
        archived: tx.account_id !== null && archivedIds.includes(tx.account_id),
      };
    });
    const moved: Activity[] = transfers
      .filter(t => !month || t.transfer_date.startsWith(month))
      .map(t => ({
        id: `transfer-${t.id}`, date: t.transfer_date,
        title: `${accountName(t.source_account_id)} → ${accountName(t.destination_account_id)}`,
        description: t.description || "Between manually tracked accounts",
        accountLabel: "Internal transfer · No income or expense", source: "manual", sourceText: "Manual", kind: "transfer",
        amount: usd(t.amount),
        archived: archivedIds.includes(t.source_account_id) || archivedIds.includes(t.destination_account_id),
      }));
    // Counted bank transactions already appear above as ledger entries; show the rest for reference.
    const bank: Activity[] = bankRows
      .filter(tx => !tx.counted)
      .filter(tx => !month || tx.date.startsWith(month))
      .filter(tx => Number.isFinite(Number(tx.amount)))
      .map(tx => ({
        id: `bank-${tx.id}`, date: tx.date, title: tx.merchant_name || tx.name,
        description: tx.category || "Bank activity",
        accountLabel: tx.institution, source: "bank", sourceText: bankSourceText(tx.environment),
        kind: tx.kind,
        // Plaid's convention is opposite to a ledger: positive = money out.
        amount: signedUsd(Math.abs(Number(tx.amount)), Number(tx.amount) < 0),
        pending: tx.pending, bank: tx, note: notCountedReason(tx),
      }));
    return [...ledger, ...moved, ...bank].sort((a,b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
  }, [rows, transfers, bankRows, month, accountName, archivedIds]);

  const filtered = useMemo(() => activity.filter(item =>
    (kindFilter === "all" || item.kind === kindFilter || (kindFilter === "expense" && item.kind === "refund")) &&
    (sourceFilter === "all" || item.source === sourceFilter) &&
    [item.title, item.description, item.accountLabel, item.kind, item.source]
      .join(" ").toLowerCase().includes(search.trim().toLowerCase()),
  ), [activity, kindFilter, sourceFilter, search]);
  const hasBank = bankRows.length > 0;
  const hasManual = rows.length > 0 || transfers.length > 0;
  const editableAccounts = archiveStatusKnown ? accounts.filter(a => !archivedIds.includes(a.id)) : [];

  function update<K extends keyof TransactionInput>(key: K, value: TransactionInput[K]) {
    setForm(v => ({ ...v, [key]: value }));
  }
  function openCreate() {
    setEditingId(null); setForm(blank(dateToday())); setFormError(""); setNotice("");
    if (!editor.current?.open) editor.current?.showModal();
  }
  function openEdit(tx: Transaction) {
    if (!archiveStatusKnown) { setNotice("Account archive status is unavailable. Refresh before editing."); return; }
    if (tx.account_id !== null && archivedIds.includes(tx.account_id)) {
      setNotice("Restore this archived account from Accounts before editing its transactions."); return;
    }
    setEditingId(tx.id);
    // Only manual/imported entries are editable; refunds come from banks, which are read-only.
    setForm({kind: tx.kind === "refund" ? "income" : tx.kind, amount: tx.amount, category: tx.category,
      description: tx.description, transaction_date: tx.transaction_date, account_id: tx.account_id});
    setFormError(""); setNotice("");
    if (!editor.current?.open) editor.current?.showModal();
  }
  function closeEditor() { if (!busy) editor.current?.close(); }
  function onEditorClose() { setEditingId(null); setForm(blank(dateToday())); setFormError(""); }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setFormError("");
    try {
      if (editingId !== null) { await api.updateTransaction(editingId, form); setNotice("Transaction updated."); }
      else { await api.createTransaction(form); setNotice("Transaction saved."); }
      editor.current?.close(); setEditingId(null); setForm(blank(dateToday())); reload();
    } catch (e) { setFormError((e as Error).message); }
    finally { setBusy(false); }
  }
  // Bank transactions: amounts and dates come from the bank; only the category and visibility change.
  async function changeBankCategory(tx: BankTransaction) {
    const next = window.prompt(`Category for ${tx.merchant_name || tx.name} (leave empty to use the bank's category)`, tx.category || "");
    if (next === null) return;
    setBusy(true); setNotice("");
    try {
      await request(`/api/plaid/transactions/${tx.id}`, {method: "PATCH", body: JSON.stringify(next.trim() ? {category: next.trim()} : {reset_category: true})});
      setNotice("Category updated."); reload();
    } catch (e) { setNotice((e as Error).message); }
    finally { setBusy(false); }
  }
  async function toggleBankHidden(tx: BankTransaction) {
    setBusy(true); setNotice("");
    try {
      await request(`/api/plaid/transactions/${tx.id}`, {method: "PATCH", body: JSON.stringify({hidden: !tx.hidden})});
      setNotice(tx.hidden ? "Transaction shown and counted again." : "Transaction hidden. It no longer counts in your totals."); reload();
    } catch (e) { setNotice((e as Error).message); }
    finally { setBusy(false); }
  }
  async function remove(tx: Transaction) {
    if (!window.confirm(`Permanently delete ${tx.category} (${signedUsd(tx.amount, tx.kind === "income")})?`)) return;
    setBusy(true); setNotice("");
    try { await api.deleteTransaction(tx.id); setNotice("Transaction deleted."); reload(); }
    catch (e) { setNotice((e as Error).message); }
    finally { setBusy(false); }
  }

  return <div className={`page-stack ${styles.compactPage}`}>
    <div className={styles.toolbar}>
      <div className={styles.titleBlock}>
        <h1 className={styles.pageTitle}>Transactions</h1>
        <p>Income, expenses and transfers in one place, including linked bank accounts you count in totals.</p>
      </div>
      <div className={styles.actions}>
        <PeriodSelect month={month} onChange={setMonth} />
        <Link href="/accounts" className={`secondary-button ${styles.transferLink}`} title="Record a manual transfer in Accounts"><ArrowLeftRight size={15}/> Record transfer</Link>
        <button type="button" className="primary-button" onClick={openCreate}><Plus size={15}/> Add transaction</button>
      </div>
    </div>
    {error && <ErrorBanner message={error} onRetry={reload}/>}
    {bankError && <p className={styles.softWarning} role="status">{bankError} <button type="button" onClick={reload}>Retry</button></p>}
    {notice && <div className="notice" role="status">{notice}</div>}

    <section className={styles.historyPanel} aria-labelledby="transaction-history-heading">
      <div className={styles.panelHead}>
        <div>
          <h2 id="transaction-history-heading">Activity history <span>{filtered.length}</span></h2>
          <p>{monthLabel(month)} · Internal transfers appear once and never count as income or spending.</p>
        </div>
        <button type="button" className="icon-button bordered" onClick={reload} title="Refresh activity" aria-label="Refresh activity"><RotateCcw size={16}/></button>
      </div>
      <div className={styles.filtersToolbar}>
        <div className={styles.filterGroup} role="group" aria-label="Filter by transaction type">
          {kinds.map(k => <button type="button" key={k.value} onClick={() => setKindFilter(k.value)} aria-pressed={kindFilter === k.value} className={kindFilter === k.value ? styles.activeFilter : ""}>{k.label}</button>)}
        </div>
        <div className={styles.filterGroup} role="group" aria-label="Filter by account source">
          {([{value:"all",label:"All sources"},{value:"manual",label:"Manual"},{value:"bank",label:"Bank"}] as const).map(s =>
            <button type="button" key={s.value} onClick={() => setSourceFilter(s.value)} aria-pressed={sourceFilter === s.value} className={sourceFilter === s.value ? styles.activeFilter : ""}>{s.label}</button>
          )}
        </div>
      </div>
      <div className={styles.searchLine}>
        <label className={styles.searchBox}>
          <Search size={16}/>
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search activity, account or merchant" aria-label="Search loaded financial activity"/>
        </label>
        <span className={styles.count}>{filtered.length} shown</span>
      </div>
      {loading ? <Loading/> : !filtered.length ?
        <div className={styles.emptyState}>
          <Empty text="No matching activity" sub={error ? "One or more sources failed to load. Refresh to retry." : month ? "Try another month, clear the filters, or record a transaction or transfer." : "Record an expense, income or transfer to get started."}/>
        </div> :
        <div className={styles.listWrap}>
          <table className={styles.activityTable}>
            <thead><tr><th>Date</th><th>Activity</th><th>Account / source</th><th>Type</th><th className={styles.alignRight}>Amount</th><th className={styles.alignRight}>Manage</th></tr></thead>
            <tbody>{filtered.map(item => <tr key={item.id}>
              <td className={styles.date}>{shortDate(item.date)}</td>
              <td><div className={styles.activityIdentity}>
                <span className={styles.rowIcon}>{item.kind === "transfer" ? <ArrowLeftRight size={15}/> : item.source === "bank" ? <RecognizedMerchantIcon merchant={item.title} category={item.description} kind={item.kind === "expense" ? "expense" : "income"} enhanced={enhanced}/> : enhanced && item.transaction ? <RecognizedMerchantIcon merchant={item.title} category={item.transaction.category} kind={item.transaction.kind === "expense" ? "expense" : "income"} enhanced={enhanced}/> : <ReceiptText size={15}/>}</span>
                <span className={styles.activityName}><strong title={item.title}>{item.title}</strong><small title={item.description}>{item.description}</small></span>
              </div></td>
              <td><span className={styles.accountName} title={item.accountLabel}>{item.accountLabel}</span>
                <span className={styles.sourceLabel}><i className={item.source === "bank" ? styles.bankDot : styles.manualDot}/>{item.sourceText}{item.archived ? " · Archived" : ""}{item.note ? ` · ${item.note}` : ""}</span></td>
              <td><span className={`${styles.kindTag} ${styles[item.kind === "refund" ? "income" : item.kind]}`}>{item.kind === "transfer" ? "Transfer" : item.kind === "income" ? "Income" : item.kind === "refund" ? "Refund" : "Expense"}</span></td>
              <td className={`${styles.alignRight} ${styles.amount} ${item.kind === "income" || item.kind === "refund" ? styles.incoming : ""}`}>{item.amount}</td>
              <td className={styles.alignRight}>{item.bank ? <div className={styles.rowActions}>
                <button type="button" className="icon-button bordered" title="Change category" aria-label={`Change category of ${item.title}`} onClick={() => void changeBankCategory(item.bank!)} disabled={busy || item.kind === "transfer"}><Tag size={14}/></button>
                <button type="button" className="icon-button bordered" title={item.bank.hidden ? "Show and count again" : "Hide (stop counting)"} aria-label={`${item.bank.hidden ? "Show" : "Hide"} ${item.title}`} onClick={() => void toggleBankHidden(item.bank!)} disabled={busy}>{item.bank.hidden ? <Eye size={14}/> : <EyeOff size={14}/>}</button>
              </div> : item.transaction && !item.archived && archiveStatusKnown ? <div className={styles.rowActions}>
                <button type="button" className="icon-button bordered" title="Edit manual transaction" aria-label={`Edit ${item.title}`} onClick={() => openEdit(item.transaction!)} disabled={busy}><Edit3 size={14}/></button>
                <button type="button" className="icon-button bordered danger" title="Delete manual transaction" aria-label={`Delete ${item.title}`} onClick={() => remove(item.transaction!)} disabled={busy}><Trash2 size={14}/></button>
              </div> : <span className={styles.readOnly}>{item.kind === "transfer" ? "In Accounts" : "Read only"}</span>}</td>
            </tr>)}</tbody>
          </table>
        </div>}
      {truncated && <div className={styles.footerNote} role="status"><span>Showing the newest {LEDGER_LIMIT.toLocaleString()} records. Choose a month to see older activity.</span></div>}
      <div className={styles.footerNote}>
        <Wallet size={13}/><span>{hasManual ? "Manual, imported and counted bank transactions are shown together; transfers don't affect income or spending, and refunds reduce spending." : "Activity will appear here when recorded or synced from a linked bank."} {hasBank ? "Bank transactions are read-only: change their category or hide them. Accounts you don't count in totals are listed for reference only." : "Linked bank activity appears automatically after a bank is connected."} The newest {LEDGER_LIMIT.toLocaleString()} entries are loaded.</span>
      </div>
    </section>

    <dialog ref={editor} className={styles.dialog} aria-labelledby="transaction-dialog-title"
      onClose={onEditorClose} onCancel={e => { if (busy) e.preventDefault(); }}
      onClick={e => { if (e.target === e.currentTarget) closeEditor(); }}>
      <div className={styles.dialogContent}>
        <div className={styles.dialogHeader}>
          <div><h2 id="transaction-dialog-title">{editingId !== null ? "Edit transaction" : "Add transaction"}</h2>
            <p>{editingId !== null ? "Update this manually recorded transaction." : "Record income or expenses for a manually tracked account."}</p></div>
          <button type="button" className={styles.closeButton} aria-label="Close transaction form" onClick={closeEditor} disabled={busy}><X size={19}/></button>
        </div>
        <form onSubmit={submit} className={styles.modalForm}>
          <div className={styles.formGrid}>
            <label>Type
              <select value={form.kind} onChange={e => update("kind", e.target.value as TransactionKind)}>
                <option value="expense">Expense</option><option value="income">Income</option>
              </select>
            </label>
            <label>Amount (USD)
              <input required min="0.01" step="0.01" type="number" value={form.amount} onChange={e => update("amount", e.target.value)} placeholder="0.00"/>
            </label>
            <label>Category
              <input autoFocus required maxLength={100} value={form.category} onChange={e => update("category", e.target.value)} placeholder="Groceries, Salary..."/>
            </label>
            <label>Date
              <input required type="date" value={form.transaction_date} onChange={e => update("transaction_date", e.target.value)}/>
            </label>
            <label>Manual account
              <select value={form.account_id ?? ""} onChange={e => update("account_id", e.target.value ? Number(e.target.value) : null)}>
                <option value="">Unassigned</option>
                {editableAccounts.map(a => <option value={a.id} key={a.id}>{a.name}</option>)}
              </select>
            </label>
            <label className={styles.fullWidth}>Description (optional)
              <input maxLength={500} value={form.description || ""} onChange={e => update("description", e.target.value || null)} placeholder="Additional details"/>
            </label>
          </div>
          {formError && <p className={styles.formError} role="alert">{formError}</p>}
          <div className={styles.modalFooter}>
            <button type="button" className="secondary-button" onClick={closeEditor} disabled={busy}>Cancel</button>
            <button type="submit" className="primary-button" disabled={busy}>
              {editingId !== null ? <Check size={16}/> : <Plus size={16}/>}
              {busy ? "Saving…" : editingId !== null ? "Update transaction" : "Save transaction"}
            </button>
          </div>
        </form>
      </div>
    </dialog>
  </div>;
}
