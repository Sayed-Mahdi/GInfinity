"use client";

import Link from "next/link";
import {
  AlertTriangle, ArrowLeft, ArrowRight, CalendarDays, Car, CheckCircle2, CircleHelp,
  Coffee, Home, Landmark, Pencil, Plus, RefreshCw, Settings2,
  Search, ShieldCheck, ShoppingBag, ShoppingBasket, Trash2, UtensilsCrossed,
  Wallet, X,
  type LucideIcon,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { budgetsApi, type BudgetListing, type BudgetRow } from "@/lib/api";
import {budgetAccountsApi, type BudgetScope} from "@/lib/budget-accounts-api";
import type {Account, AccountType} from "@/lib/types";
import styles from "./budgets.module.css";

const currentMonth = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};
const money = (amount: string | number) => {
  const num = Number(amount);
  if (!Number.isFinite(num)) return "—";
  return `${num < 0 ? "−" : ""}$${Math.abs(num).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};
const defaultScope: BudgetScope = {selection_mode:"all", selected_account_ids:[], include_unassigned:true, warning_threshold:80};
const monthLabel = (value: string) => {
  const date = new Date(`${value}-01T12:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("en-US", { month: "long", year: "numeric" });
};

function categoryIcon(category: string): LucideIcon {
  const s = category.toLowerCase();
  if (/dining|restaurant|food|eat|meal|delivery/.test(s)) return UtensilsCrossed;
  if (/rent|home|housing|mortgage|utilities/.test(s)) return Home;
  if (/grocery|groceries|supermarket/.test(s)) return ShoppingBasket;
  if (/car|auto|fuel|gas|transport|travel|uber|lyft/.test(s)) return Car;
  if (/coffee|cafe/.test(s)) return Coffee;
  if (/shopping|clothes|retail/.test(s)) return ShoppingBag;
  return Wallet;
}

export default function BudgetsPage() {
  const [month, setMonth] = useState(currentMonth);
  const [data, setData] = useState<BudgetListing | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [pageError, setPageError] = useState("");
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [editId, setEditId] = useState<number | null>(null);
  const [category, setCategory] = useState("");
  const [limit, setLimit] = useState("");
  const budgetDialog = useRef<HTMLDialogElement>(null);
  const accountDialog = useRef<HTMLDialogElement>(null);
  const manageDialog = useRef<HTMLDialogElement>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [scope, setScope] = useState<BudgetScope>(defaultScope);
  const [scopeDraft, setScopeDraft] = useState<BudgetScope>(defaultScope);
  const [accountsLoading, setAccountsLoading] = useState(true);
  const [accountsError, setAccountsError] = useState("");
  const [accountError, setAccountError] = useState("");
  const [accountBusy, setAccountBusy] = useState(false);
  const [accountStep, setAccountStep] = useState<"choose" | "existing" | "manual" | "bank">("choose");
  const [manualName, setManualName] = useState("");
  const [manualType, setManualType] = useState<AccountType>("checking");
  const [openingBalance, setOpeningBalance] = useState("0.00");
  const guideDialog = useRef<HTMLDialogElement>(null);
  const loadVersion = useRef(0);

  const load = useCallback(async (value: string) => {
    const version = ++loadVersion.current;
    setLoading(true);
    setPageError("");
    setData(null);
    try {
      const result = await budgetsApi.list(value);
      if (loadVersion.current === version) setData(result);
    } catch (e) {
      if (loadVersion.current === version) setPageError((e as Error).message);
    } finally {
      if (loadVersion.current === version) setLoading(false);
    }
  }, []);

  const refreshAccounts = useCallback(async () => {
    setAccountsLoading(true);
    setAccountsError("");
    try {
      const [list, settings] = await Promise.all([budgetAccountsApi.accounts(),budgetAccountsApi.getSettings()]);
      setAccounts(list);
      setScope(settings);
    } catch (e) { setAccountsError((e as Error).message); }
    finally {setAccountsLoading(false);}
  }, []);

  useEffect(() => { void refreshAccounts(); }, [refreshAccounts]);
  useEffect(() => {
    void load(month);
    return () => { loadVersion.current += 1; };
  }, [month, load]);

  const includedAccounts = accounts.filter(a=>scope.selection_mode==="all" || scope.selected_account_ids.includes(a.id));
  const includeUnassigned = scope.selection_mode==="all" || scope.include_unassigned;
  const excludedAccounts = accounts.filter(a=>scope.selection_mode==="selected" && !scope.selected_account_ids.includes(a.id));

  function startAddAccount(step:"choose"|"existing"|"manual"|"bank"="choose") {
    setAccountStep(step); setManualName(""); setManualType("checking"); setOpeningBalance("0.00"); setAccountError("");
    accountDialog.current?.showModal();
  }
  function startManage() {
    setScopeDraft({...scope,selected_account_ids: scope.selection_mode==="all" ? accounts.map(a=>a.id) : [...scope.selected_account_ids]});
    setAccountError(""); manageDialog.current?.showModal();
  }
  async function saveScope(next:BudgetScope) {
    if (accountBusy) return false;
    setAccountBusy(true); setAccountError("");
    try {
      const result=await budgetAccountsApi.saveSettings(next);
      setScope(result);
      await load(month);
      setNotice("Budget account preferences saved.");
      return true;
    } catch(e) { setAccountError((e as Error).message); return false; }
    finally {setAccountBusy(false);}
  }
  async function includeAccount(id:number) {
    const next:BudgetScope={...scope,selection_mode:"selected", selected_account_ids:[...new Set([...includedAccounts.map(a=>a.id),id])], include_unassigned:includeUnassigned};
    if(await saveScope(next)) accountDialog.current?.close();
  }
  async function addManualAccount(event:FormEvent<HTMLFormElement>) {
    event.preventDefault(); if(accountBusy) return;
    setAccountBusy(true); setAccountError("");
    try {
      const added=await budgetAccountsApi.createManual({name:manualName.trim(),account_type:manualType,currency:"USD",opening_balance:openingBalance || "0.00"});
      // An account is a ledger, not a bank connection. No transactions or budgets are created here.
      const next:BudgetScope={...scope,selection_mode:"selected", selected_account_ids:[...new Set([...includedAccounts.map(a=>a.id),added.id])],include_unassigned:includeUnassigned};
      setAccounts(prev=>[...prev,added]);
      try {
        const saved=await budgetAccountsApi.saveSettings(next);
        setScope(saved);
        await load(month);
        setNotice("Manual account created and included in budgets.");
        accountDialog.current?.close();
      } catch (e) {
        setAccountError(`Manual account created, but could not select it for budgets: ${(e as Error).message}. Select it under Manage.`);
      }
    } catch (e) {setAccountError((e as Error).message);}
    finally {setAccountBusy(false);}
  }

  const rows = data?.budgets ?? [];
  const visibleRows = rows.filter(row => row.category.toLowerCase().includes(search.trim().toLowerCase()));
  const overBudget = rows.filter(row => row.status === "over").length;
  const nearLimit = rows.filter(row => row.status === "warning").length;

  function openBudget(row?: BudgetRow) {
    setEditId(row?.id ?? null);
    setCategory(row?.category ?? "");
    setLimit(row?.limit_amount ?? "");
    setFormError("");
    setNotice("");
    if (!budgetDialog.current?.open) budgetDialog.current?.showModal();
  }

  function closeBudget() {
    if (busy) return;
    budgetDialog.current?.close();
  }

  function afterBudgetClose() {
    setEditId(null);
    setCategory("");
    setLimit("");
    setFormError("");
  }

  async function saveBudget(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setFormError("");
    setBusy(true);
    try {
      const next = editId === null
        ? await budgetsApi.create({ month, category: category.trim(), limit_amount: limit })
        : await budgetsApi.update(editId, { category: category.trim(), limit_amount: limit });
      setData(next);
      setNotice(editId === null ? "Budget created." : "Budget updated.");
      budgetDialog.current?.close();
    } catch (e) {
      setFormError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function removeBudget() {
    if (editId === null || busy) return;
    if (!window.confirm(`Delete the ${category} budget for ${monthLabel(month)}?\n\nThis removes only the budget. Your transactions will not be deleted.`)) return;
    setFormError("");
    setBusy(true);
    try {
      const next = await budgetsApi.remove(editId);
      setData(next);
      setNotice("Budget removed. Your transactions are unchanged.");
      budgetDialog.current?.close();
    } catch (e) {
      setFormError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return <div className={styles.page}>
    <header className={styles.header}>
      <h1>Budgets</h1>
      <div className={styles.headerActions}>
        <label className={styles.monthInput}>
          <CalendarDays size={15} aria-hidden="true" />
          <span className={styles.srOnly}>Budget month</span>
          <input type="month" value={month} aria-label="Budget month" onChange={e => setMonth(e.target.value || currentMonth())}/>
        </label>
        <button type="button" className={styles.primaryButton} onClick={() => openBudget()}>
          <Plus size={16} aria-hidden="true" /> Add Budget
        </button>
      </div>
    </header>

    {pageError && <div className={styles.error} role="alert">{pageError} <button type="button" onClick={() => void load(month)}>Try again</button></div>}
    {notice && <div className={styles.success} role="status"><CheckCircle2 size={15}/>{notice}</div>}

    <section className={styles.spendingAccounts} aria-label="Budget spending accounts">
      <div className={styles.spendingAccountsHead}>
        <div><h2>Spending accounts</h2><p>Choose which recorded expenses count toward your budgets.</p></div>
        <button type="button" className={styles.manageButton} disabled={accountsLoading || !!accountsError} onClick={startManage}><Settings2 size={15}/> Manage</button>
      </div>
      {accountsError && <div className={styles.error} role="alert">Unable to load accounts: {accountsError} <button onClick={()=>void refreshAccounts()}>Retry</button></div>}
      <div className={styles.accountChips}>
        {accountsLoading ? <span className={styles.accountHint}>Loading accounts…</span> : <>
          {includedAccounts.map(a=><span key={a.id} className={styles.accountChip} title="Manual account (not bank-synced)"><Wallet size={14}/>{a.name}<small>Manual</small></span>)}
          {includeUnassigned && <span className={styles.accountChip} title="Recorded transactions not assigned to an account"><Wallet size={14}/>Unassigned transactions</span>}
          {includedAccounts.length===0 && !includeUnassigned && <span className={styles.accountHint}>No spending accounts selected</span>}
          <button type="button" className={styles.addAccountButton} onClick={()=>startAddAccount()}><Plus size={14}/> Add Account</button>
        </>}
      </div>
      {scope.selection_mode==="selected" && <p className={styles.scopeNote}>Budget amounts reflect only selected accounts{includeUnassigned ? " and unassigned transactions" : ""}.</p>}
      <p className={styles.scopeNote}>Real bank linking is not active yet. Budgets count your manual accounts and imported statements; Sandbox test banks on the Accounts page are a preview and are not counted.</p>
    </section>

    <section className={styles.metrics} aria-label="Monthly budget totals" aria-busy={loading}>
      <div className={styles.metric}>
        <span>Monthly Budget</span><strong>{loading ? "—" : money(data?.total_allocated ?? 0)}</strong>
        <small>Spending limits set by you · {rows.length} {rows.length === 1 ? "budget" : "budgets"}</small>
      </div>
      <div className={styles.metric}>
        <span>Budgeted spending</span><strong>{loading ? "—" : money(data?.budgeted_spending ?? 0)}</strong>
        <small>Posted expense transactions</small>
      </div>
      <div className={styles.metric}>
        <span>Remaining</span><strong className={!loading && Number(data?.remaining ?? 0) < 0 ? styles.negative : ""}>{loading ? "—" : money(data?.remaining ?? 0)}</strong>
        <small>{Number(data?.remaining ?? 0) < 0 && !loading ? "Over combined limit" : "Against category limits"}</small>
      </div>
      <div className={styles.metric}>
        <span>Needs attention</span><strong className={Number(data?.alerts ?? 0) > 0 ? styles.negative : ""}>{loading ? "—" : `${data?.alerts ?? 0} ${data?.alerts === 1 ? "category" : "categories"}`}</strong>
        <small>{overBudget > 0 ? `${overBudget} over budget` : nearLimit > 0 ? `${nearLimit} near limit` : "No current warnings"}</small>
      </div>
    </section>

    <section className={styles.budgetPanel} aria-label="Category budgets">
      <div className={styles.panelHeader}>
        <div><h2>Category Budgets</h2><p>{monthLabel(month)} · {rows.length} configured</p></div>
        <div className={styles.panelTools}>
          <label className={styles.searchBox}>
            <Search size={15} aria-hidden="true"/>
            <span className={styles.srOnly}>Search budgets</span>
            <input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search budgets" aria-label="Search budgets"/>
          </label>
          <button type="button" title="Refresh budgets" aria-label="Refresh budgets" className={styles.iconButton} disabled={loading} onClick={() => void load(month)}><RefreshCw size={16}/></button>
        </div>
      </div>
      {loading ? <div className={styles.empty}>Loading your budgets…</div> : rows.length === 0 ?
        <div className={styles.empty}>
          <Wallet size={26}/><strong>No budgets for {monthLabel(month)}</strong>
          <p>Create a spending limit for Dining, Rent, Groceries, or any category.</p>
          <button type="button" className={styles.secondaryButton} onClick={() => openBudget()}><Plus size={14}/> Add your first budget</button>
        </div> : visibleRows.length === 0 ?
        <div className={styles.empty}><Search size={23}/><strong>No matching budgets</strong><p>Try another category name.</p></div> :
        <div className={styles.budgetRows}>
          {visibleRows.map(row => {
            const Icon = categoryIcon(row.category);
            const isOver = row.status === "over";
            const isWarning = row.status === "warning";
            return <article className={styles.budgetRow} key={row.id}>
              <div className={styles.budgetRowTop}>
                <div className={styles.budgetName}><div className={styles.categoryIcon}><Icon size={17} aria-hidden="true"/></div><strong>{row.category}</strong></div>
                <div className={styles.budgetAmount}>
                  <strong>{money(row.spent)} <span>/ {money(row.limit_amount)}</span></strong>
                  <button type="button" className={styles.iconButton} aria-label={`Edit ${row.category} budget`} title={`Edit ${row.category}`} onClick={() => openBudget(row)}><Pencil size={15}/></button>
                </div>
              </div>
              <div className={styles.progressTrack} role="progressbar" aria-label={`${row.category} budget utilization`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.max(0, Number(row.utilization)))}>
                <div className={`${styles.progressFill} ${isOver ? styles.progressOver : isWarning ? styles.progressWarning : ""}`} style={{width:`${Math.min(100, Math.max(0, Number(row.utilization)))}%`}}/>
              </div>
              <div className={styles.budgetRowFoot}>
                <span className={isOver ? styles.negative : isWarning ? styles.warning : undefined}>
                  {isOver ? <><AlertTriangle size={13} aria-hidden="true"/> {money(Math.abs(Number(row.remaining)))} over budget</> :
                  isWarning ? <><AlertTriangle size={13} aria-hidden="true"/> {money(row.remaining)} left · Near limit</> :
                  <>{money(row.remaining)} remaining · On track</>}
                </span>
                <small>{Number(row.utilization).toLocaleString("en-US", {maximumFractionDigits: 1})}% used</small>
              </div>
            </article>;
          })}
        </div>}
    </section>

    <footer className={styles.footer}>
      <div className={styles.outside}><span>Spending outside budgets</span><strong>{loading ? "—" : money(data?.unbudgeted_spending ?? 0)}</strong></div>
      <button type="button" className={styles.guideButton} onClick={() => guideDialog.current?.showModal()}><CircleHelp size={16}/> Budget guide</button>
    </footer>

    <dialog ref={budgetDialog} className={styles.dialog} aria-label={editId === null ? "Add Budget" : "Edit Budget"} onClose={afterBudgetClose} onCancel={e => { if (busy) e.preventDefault(); }}>
      <div className={styles.dialogInner}>
        <div className={styles.dialogHeader}>
          <div><h2>{editId === null ? "Add Budget" : "Edit Budget"}</h2><p>{monthLabel(month)} · Category spending limit</p></div>
          <button type="button" className={styles.iconButton} aria-label="Close budget form" disabled={busy} onClick={closeBudget}><X size={18}/></button>
        </div>
        <form className={styles.form} onSubmit={saveBudget}>
          <label>Category
            <input autoFocus list="ginfinity-budget-category-list" maxLength={100} value={category} required placeholder="e.g. Dining" onChange={e => setCategory(e.target.value)}/>
          </label>
          <datalist id="ginfinity-budget-category-list">{(data?.categories_used ?? []).map(c => <option key={c.category} value={c.category}/>)}</datalist>
          <label>Monthly spending limit (USD)
            <input type="number" min="0.01" max="9999999999999999" step="0.01" required value={limit} onChange={e => setLimit(e.target.value)} placeholder="300.00"/>
          </label>
          <p className={styles.formHint}><ShieldCheck size={14}/> Budgets track recorded expenses; creating one does not transfer money.</p>
          {formError && <p className={styles.error} role="alert">{formError}</p>}
          <div className={styles.formFooter}>
            {editId !== null && <button type="button" className={styles.deleteButton} disabled={busy} onClick={() => void removeBudget()}><Trash2 size={15}/> Delete budget</button>}
            <button type="button" className={styles.secondaryButton} disabled={busy} onClick={closeBudget}>Cancel</button>
            <button type="submit" className={styles.primaryButton} disabled={busy}>{busy ? "Saving…" : editId === null ? "Create Budget" : "Save changes"}</button>
          </div>
        </form>
      </div>
    </dialog>

    <dialog ref={accountDialog} className={styles.dialog} aria-label="Add Account" onCancel={e=>{if(accountBusy)e.preventDefault()}}>
      <div className={styles.dialogInner}>
        <div className={styles.dialogHeader}>
          <div><h2>{accountStep==="choose"?"Add Account":accountStep==="existing"?"Select Existing Account":accountStep==="manual"?"Add Manually":"Connect a Bank"}</h2>
            <p>{accountStep==="choose"?"How would you like to track spending?":"StalkMoney · Budget spending accounts"}</p></div>
          <button type="button" className={styles.iconButton} disabled={accountBusy} onClick={()=>accountDialog.current?.close()} aria-label="Close Add Account"><X size={18}/></button>
        </div>
        {accountStep==="choose" ? <div className={styles.accountChoices}>
          <button type="button" className={styles.choice} onClick={()=>setAccountStep("existing")}><Wallet size={20}/><span><strong>Select Existing Account</strong><small>Use an account already added to StalkMoney</small></span><ArrowRight size={16}/></button>
          <button type="button" className={styles.choice} onClick={()=>setAccountStep("bank")}><Landmark size={20}/><span><strong>Connect a Bank</strong><small>Real banks not available yet · Sandbox test banks are a preview on Accounts</small></span><ArrowRight size={16}/></button>
          <button type="button" className={styles.choice} onClick={()=>setAccountStep("manual")}><Plus size={20}/><span><strong>Add Manually</strong><small>Create checking, savings, or cash account</small></span><ArrowRight size={16}/></button>
        </div> : accountStep==="existing" ? <div className={styles.accountChoices}>
          {excludedAccounts.length===0 ? <p className={styles.dialogCopy}>Every existing account is already included. You can create a manual account instead.</p> : excludedAccounts.map(a=><button key={a.id} type="button" className={styles.choice} disabled={accountBusy} onClick={()=>void includeAccount(a.id)}><Wallet size={19}/><span><strong>{a.name}</strong><small>{a.account_type} · Existing StalkMoney account</small></span><Plus size={16}/></button>)}
        </div> : accountStep==="manual" ? <form className={styles.form} onSubmit={addManualAccount}>
          <label>Account name<input autoFocus required maxLength={100} value={manualName} onChange={e=>setManualName(e.target.value)} placeholder="e.g. My Cash Wallet"/></label>
          <label>Account type<select value={manualType} onChange={e=>setManualType(e.target.value as AccountType)}><option value="checking">Checking</option><option value="savings">Savings</option><option value="cash">Cash</option></select></label>
          <label>Opening balance (USD)<input type="number" min="-9999999999999999" max="9999999999999999" step="0.01" required value={openingBalance} onChange={e=>setOpeningBalance(e.target.value)}/></label>
          <p className={styles.formHint}><ShieldCheck size={14}/> Opening balances do not count as spending. Add transactions or import a statement to track expenses.</p>
          <button type="submit" className={styles.primaryButton} disabled={accountBusy||!manualName.trim()}>{accountBusy?"Creating…":"Create & include account"}</button>
        </form> : <div className={styles.guideContent}>
          <div className={styles.infoBlock}><Landmark size={21}/><p><strong>Real bank linking is not available yet.</strong> Budgets count manual transactions and statement imports. The Plaid Sandbox test banks on the Accounts page are a read-only preview, and their transactions are not included in budgets. No bank will be linked from this dialog.</p></div>
          <div className={styles.dialogActions}><Link className={styles.secondaryButton} href="/accounts" onClick={()=>accountDialog.current?.close()}>View Accounts <ArrowRight size={14}/></Link><Link className={styles.primaryButton} href="/imports" onClick={()=>accountDialog.current?.close()}>Import statement <ArrowRight size={14}/></Link></div>
        </div>}
        {accountError && <p className={styles.error} role="alert">{accountError}</p>}
        {accountStep!=="choose" && <button type="button" disabled={accountBusy} className={styles.backButton} onClick={()=>{setAccountError("");setAccountStep("choose")}}><ArrowLeft size={14}/> Back to options</button>}
      </div>
    </dialog>

    <dialog ref={manageDialog} className={styles.dialog} aria-label="Manage Spending Accounts" onCancel={e=>{if(accountBusy)e.preventDefault()}}>
      <div className={styles.dialogInner}>
        <div className={styles.dialogHeader}><div><h2>Manage Spending Accounts</h2><p>Choose your monthly budget tracking preferences.</p></div>
          <button type="button" className={styles.iconButton} disabled={accountBusy} onClick={()=>manageDialog.current?.close()} aria-label="Close Manage"><X size={18}/></button></div>
        <form className={styles.manageForm} onSubmit={async e=>{e.preventDefault();if(await saveScope(scopeDraft))manageDialog.current?.close()}}>
          <label className={styles.settingRow}><span><strong>Include all recorded accounts</strong><small>Automatically include new manually added accounts</small></span><input type="checkbox" checked={scopeDraft.selection_mode==="all"} onChange={e=>setScopeDraft(v=>({...v,selection_mode:e.target.checked?"all":"selected"}))}/></label>
          {scopeDraft.selection_mode==="selected" && <>
            <h3>Choose accounts</h3>
            <div className={styles.manageAccountScroll}>
              {accounts.length===0 && <p className={styles.dialogCopy}>No accounts yet. Add a manual account from Add Account.</p>}
              {accounts.map(a=><label key={a.id} className={styles.settingRow}><span><strong>{a.name}</strong><small>{a.account_type} · Manual</small></span><input type="checkbox" checked={scopeDraft.selected_account_ids.includes(a.id)} onChange={e=>setScopeDraft(v=>({...v,selected_account_ids:e.target.checked?[...v.selected_account_ids,a.id]:v.selected_account_ids.filter(id=>id!==a.id)}))}/></label>)}
            </div>
            <label className={styles.settingRow}><span><strong>Include unassigned transactions</strong><small>Expenses recorded without an account</small></span><input type="checkbox" checked={scopeDraft.include_unassigned} onChange={e=>setScopeDraft(v=>({...v,include_unassigned:e.target.checked}))}/></label>
          </>}
          <label className={styles.settingSelect}><span><strong>Warning level</strong><small>Highlight categories when spending reaches this percentage</small></span><select value={scopeDraft.warning_threshold} onChange={e=>setScopeDraft(v=>({...v,warning_threshold:Number(e.target.value) as 70|80|90}))}><option value={70}>70%</option><option value={80}>80%</option><option value={90}>90%</option></select></label>
          <div className={styles.bankSetting}><Landmark size={17}/><span><strong>Bank connections</strong><small>Real banks are not active yet. Sandbox test banks on Accounts are a preview and are not counted in budgets.</small></span><Link href="/accounts" onClick={()=>manageDialog.current?.close()}>View Accounts <ArrowRight size={13}/></Link></div>
          <p className={styles.formHint}><ShieldCheck size={14}/> Transfers remain excluded from spending. Changing preferences does not modify transactions, balances, or existing budget limits.</p>
          {accountError && <p className={styles.error} role="alert">{accountError}</p>}
          <div className={styles.formFooter}><button type="button" className={styles.secondaryButton} disabled={accountBusy} onClick={()=>manageDialog.current?.close()}>Cancel</button><button type="submit" className={styles.primaryButton} disabled={accountBusy}>{accountBusy?"Saving…":"Save preferences"}</button></div>
        </form>
      </div>
    </dialog>

    <dialog ref={guideDialog} className={styles.dialog} aria-label="Budget guide">
      <div className={styles.dialogInner}>
        <div className={styles.dialogHeader}><div><h2>Budget guide</h2><p>How StalkMoney calculates your spending.</p></div>
          <button type="button" className={styles.iconButton} aria-label="Close budget guide" onClick={() => guideDialog.current?.close()}><X size={18}/></button></div>
        <div className={styles.guideContent}>
          <p><CheckCircle2 size={16}/> Only recorded <strong>expense transactions</strong> count toward budgets.</p>
          <p><CheckCircle2 size={16}/> Spending is matched by category, selected month, and saved account scope. A budget is not a bank withdrawal.</p>
          <p><CheckCircle2 size={16}/> Spending in categories without a budget appears separately under <strong>Spending outside budgets</strong>.</p>
          <p><AlertTriangle size={16}/> Near-limit warnings use your chosen threshold (70%, 80%, or 90%); over-budget amounts show in red. These are on-page indicators, not push notifications.</p>
          <p><ShieldCheck size={16}/> Receipts, split expenses, and reimbursements are not counted unless there is a corresponding expense recorded in Transactions.</p>
        </div>
        <div className={styles.dialogActions}><button type="button" className={styles.primaryButton} onClick={() => guideDialog.current?.close()}>Got it</button></div>
      </div>
    </dialog>
  </div>;
}
