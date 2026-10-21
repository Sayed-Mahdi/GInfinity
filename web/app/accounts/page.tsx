"use client";

import { ArrowLeftRight, Plus, Wallet, X } from "lucide-react";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { dateToday, shortDate, usd } from "@/lib/format";
import type { Account, AccountType, Transfer } from "@/lib/types";
import { Empty, ErrorBanner, Loading, PageTitle, Panel } from "@/components/ui";
import styles from "./accounts.module.css";

export default function AccountsPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(0);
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
    Promise.all([api.accounts(), api.transfers()])
      .then(([a, t]) => { if (!cancelled) { setAccounts(a); setTransfers(t); setError(""); } })
      .catch(e => { if (!cancelled) setError(e.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [tick]);

  const total = accounts.reduce((sum, a) => sum + Number(a.balance), 0);
  const openDialog = (dialog: HTMLDialogElement | null) => {
    setNotice("");
    setFormError("");
    if (dialog && !dialog.open) dialog.showModal();
  };

  async function createAccount(event: FormEvent) {
    event.preventDefault();
    setFormError("");
    setBusy(true);
    try {
      if (!name.trim()) throw new Error("Enter an account name.");
      await api.createAccount({ name: name.trim(), account_type: type, currency: "USD", opening_balance: opening });
      setName("");
      setType("checking");
      setOpening("0.00");
      accountDialog.current?.close();
      setNotice("Account created.");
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
      const source = accounts.find(a => a.id === Number(from));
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

  return <div className="page-stack">
    <PageTitle
      eyebrow="MONEY / ACCOUNTS"
      title="Your accounts."
      subtitle="Every balance, one simple view."
      right={<div className={styles.actions}>
        <button type="button" className="secondary-button" onClick={() => openDialog(transferDialog.current)} disabled={loading || accounts.length < 2} title={accounts.length < 2 ? "Add at least two accounts to make a transfer" : "Record a transfer between your accounts"}>
          <ArrowLeftRight size={16} /> Transfer money
        </button>
        <button type="button" className="primary-button" onClick={() => openDialog(accountDialog.current)}>
          <Plus size={16} /> Add account
        </button>
      </div>}
    />
    {error && <ErrorBanner message={error} onRetry={reload} />}
    {notice && <div className="notice" role="status">{notice}</div>}

    <div className="single-summary">
      <div><span>Combined tracked account balances</span><strong>{usd(total)}</strong><p>USD · Calculated from your opening balances, linked transactions, and transfers.</p></div>
      <Wallet size={28} />
    </div>

    {loading && accounts.length === 0 ? <Loading /> : <div className="account-card-grid">
      {accounts.length ? accounts.map(a => <div className="account-card" key={a.id}>
        <span className="account-kind"><Wallet size={17} /> {a.account_type}</span>
        <h3>{a.name}</h3><strong>{usd(a.balance)}</strong><p>Opening balance {usd(a.opening_balance)}</p>
      </div>) : <div className="account-card">
        <Empty text="No accounts yet" sub="Use Add account above to create your first account." />
      </div>}
    </div>}

    <Panel title="Transfer history" sub="Latest recorded transfers · All time">
      {!transfers.length ? <Empty text="No transfers yet" sub="Your transfers will appear here." /> : <div className="recent-list">
        {transfers.map(t => <div key={t.id} className="recent-row">
          <span className="transaction-icon"><ArrowLeftRight size={17} /></span>
          <div className="recent-desc"><strong>{accounts.find(a => a.id === t.source_account_id)?.name || "Unknown"} → {accounts.find(a => a.id === t.destination_account_id)?.name || "Unknown"}</strong>
            <span>{shortDate(t.transfer_date)}{t.description ? ` · ${t.description}` : ""}</span>
          </div>
          <strong>{usd(t.amount)}</strong>
        </div>)}
      </div>}
    </Panel>

    <p className="page-footnote">This prototype shows recorded account balances, not bank-verified balances. Transfers do not enforce overdraft limits on the backend yet.</p>

    <dialog
      ref={accountDialog}
      className={styles.dialog}
      aria-labelledby="account-dialog-title"
      onClose={() => setFormError("")}
      onCancel={e => { if (busy) e.preventDefault(); }}
      onClick={e => { if (e.target === e.currentTarget && !busy) accountDialog.current?.close(); }}
    >
      <div className={styles.dialogContent}>
        <div className={styles.dialogHeader}>
          <div>
            <div className={styles.eyebrow}>ACCOUNTS</div>
            <h2 id="account-dialog-title">Add an account</h2>
            <p>Track a checking, savings, or cash account in USD.</p>
          </div>
          <button type="button" className={styles.closeButton} aria-label="Close add account" onClick={() => accountDialog.current?.close()} disabled={busy}><X size={20} /></button>
        </div>
        <form className={`field-stack ${styles.modalForm}`} onSubmit={createAccount}>
          <label>Account name<input autoFocus value={name} onChange={e => setName(e.target.value)} required maxLength={100} placeholder="e.g. Everyday Checking" /></label>
          <label>Account type<select value={type} onChange={e => setType(e.target.value as AccountType)}>
            <option value="checking">Checking</option><option value="savings">Savings</option><option value="cash">Cash</option>
          </select></label>
          <label>Opening balance (USD)<input type="number" step="0.01" value={opening} onChange={e => setOpening(e.target.value)} required /></label>
          {formError && <p className={styles.formError} role="alert">{formError}</p>}
          <div className={styles.modalFooter}>
            <button type="button" className="secondary-button" disabled={busy} onClick={() => accountDialog.current?.close()}>Cancel</button>
            <button type="submit" className="primary-button" disabled={busy}><Plus size={16} /> {busy ? "Saving..." : "Create account"}</button>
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
            <h2 id="transfer-dialog-title">Transfer money</h2>
            <p>Move funds between your accounts without changing your combined balance.</p>
          </div>
          <button type="button" className={styles.closeButton} aria-label="Close transfer money" onClick={() => transferDialog.current?.close()} disabled={busy}><X size={20} /></button>
        </div>
        <form className={`field-stack ${styles.modalForm}`} onSubmit={createTransfer}>
          <div className="form-two">
            <label>From<select autoFocus value={from} onChange={e => { setFrom(e.target.value); if (to === e.target.value) setTo(""); }} required>
              <option value="">Choose account</option>{accounts.map(a => <option key={a.id} value={a.id}>{a.name} ({usd(a.balance)})</option>)}
            </select></label>
            <label>To<select value={to} onChange={e => setTo(e.target.value)} required>
              <option value="">Choose account</option>{accounts.filter(a => String(a.id) !== from).map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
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
            <button type="submit" className="primary-button" disabled={busy || accounts.length < 2}><ArrowLeftRight size={16} /> {busy ? "Saving..." : "Transfer funds"}</button>
          </div>
        </form>
      </div>
    </dialog>
  </div>;
}
