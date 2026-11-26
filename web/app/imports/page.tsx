"use client";

import { GSuiteToolHeader, suitePageClassName } from "@/components/g-suite-tool-header";

import { ArrowRight, CheckCircle2, CircleHelp, FileUp, Upload, X } from "lucide-react";
import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, request, type ImportPreview } from "@/lib/api";
import { usd } from "@/lib/format";
import type { Account } from "@/lib/types";
import { ErrorBanner, Loading, Panel } from "@/components/ui";
import styles from "./imports.module.css";

type ImportRow = ImportPreview["rows"][number];
const canImport = (row: ImportRow) => !row.error && !row.duplicate && !row.needs_review;

export default function StatementImportPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loadingAccounts, setLoadingAccounts] = useState(true);
  const [file, setFile] = useState<File | null>(null);
  const [accountId, setAccountId] = useState("");
  const [sign, setSign] = useState<"positive_income" | "positive_expense">("positive_income");
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [categories, setCategories] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [formError, setFormError] = useState("");
  const [fileVersion, setFileVersion] = useState(0);
  const uploadDialog = useRef<HTMLDialogElement>(null);
  const guideDialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    let live = true;
    // Archived accounts are read-only, so they are not offered as import targets.
    Promise.all([
      api.accounts(),
      request<{ archived_ids: number[] }>("/api/account-lifecycle/archived").catch(() => ({ archived_ids: [] as number[] })),
    ]).then(([all, state]) => {
      if (!live) return;
      const result = all.filter(a => !state.archived_ids.includes(a.id));
      setAccounts(result);
      if (result.length === 1) setAccountId(String(result[0].id));
    }).catch((e: Error) => { if (live) setError(e.message); })
      .finally(() => { if (live) setLoadingAccounts(false); });
    return () => { live = false; };
  }, []);

  const clearPreview = useCallback(() => {
    setPreview(null); setSelected([]); setCategories({}); setError(""); setSuccess("");
  }, []);

  const totals = useMemo(() => {
    if (!preview) return { income: 0, expenses: 0 };
    const items = preview.rows.filter((r) => selected.includes(r.index));
    return {
      income: items.filter(r => r.kind === "income").reduce((s, r) => s + Number(r.amount), 0),
      expenses: items.filter(r => r.kind === "expense").reduce((s, r) => s + Number(r.amount), 0),
    };
  }, [preview, selected]);

  function formData() {
    const data = new FormData();
    if (!file || !accountId) throw new Error("Select a CSV or PDF statement and a bank account first.");
    data.append("file", file);
    data.append("account_id", accountId);
    data.append("sign", sign);
    return data;
  }

  async function handlePreview(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setFormError(""); setError(""); setSuccess(""); setPreview(null);
    try {
      const result = await api.previewImport(formData());
      setPreview(result);
      setSelected(result.rows.filter(canImport).map(r => r.index));
      setCategories({});
      uploadDialog.current?.close();
    } catch (e) { setFormError((e as Error).message); }
    finally { setBusy(false); }
  }

  async function handleCommit() {
    if (!preview || !selected.length || !file) return;
    setBusy(true); setError(""); setSuccess("");
    try {
      const data = formData();
      data.append("sha256", preview.sha256);
      data.append("selected", JSON.stringify(selected));
      data.append("categories", JSON.stringify(categories));
      const result = await api.commitImport(data);
      setSuccess(result.message);
      setPreview(null); setSelected([]); setCategories({});
      setFile(null);
      setFileVersion(version => version + 1);
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }

  function openUpload() {
    setFormError("");
    setError("");
    if (!uploadDialog.current?.open) uploadDialog.current?.showModal();
  }
  function restartImport() {
    clearPreview();
    setFile(null);
    setFileVersion(version => version + 1);
    openUpload();
  }

  const eligible = preview?.rows.filter(canImport).map(r => r.index) || [];
  function toggle(index: number) {
    setSelected(current => current.includes(index) ? current.filter(i => i !== index) : [...current, index]);
  }

  return <div className={`page-stack ${suitePageClassName}`}>
    <GSuiteToolHeader title="Import Statements" description="Import transactions from a CSV or text-based PDF." actions={
      <div className={styles.actions}>
        <button type="button" className={styles.guideLink} onClick={() => guideDialog.current?.showModal()} aria-haspopup="dialog">
          <CircleHelp size={17} aria-hidden="true"/> Import guide
        </button>
        <button type="button" className="primary-button" onClick={openUpload} aria-haspopup="dialog">
          <Upload size={17} aria-hidden="true"/> Upload Statement
        </button>
      </div>
    }/>

    {error && <ErrorBanner message={error}/>}
    {success && <div className="import-success" role="status"><CheckCircle2 size={18}/><span>{success}</span><Link href="/transactions">View transactions <ArrowRight size={15}/></Link></div>}

    {!preview && <section className={styles.emptyState} aria-labelledby="import-prompt-title">
      <div className={styles.emptyIcon}><FileUp size={26} aria-hidden="true"/></div>
      <h2 id="import-prompt-title">Upload your bank statement</h2>
      <p>Import from a CSV or text-based PDF. Always review transactions before saving.</p>
      <button type="button" className={styles.emptyAction} onClick={openUpload}>
        <Upload size={16} aria-hidden="true"/> Choose PDF or CSV
      </button>
    </section>}

    {preview && <Panel title="Review before importing" sub="Check each extracted date and amount, update categories if needed, and approve only the transactions you want to save."
      action={<button type="button" className="secondary-button" onClick={restartImport}>Choose another file</button>}>
      <div className="import-stats">
        <div><span>Available</span><strong>{preview.eligible}</strong></div>
        <div><span>Already imported</span><strong>{preview.duplicates}</strong></div>
        <div><span>Needs manual review</span><strong>{preview.review}</strong></div>
        <div><span>Invalid rows</span><strong>{preview.invalid}</strong></div>
      </div>
      <p className="import-warning">{preview.notice} This is a transaction importer, not a bank connection.</p>
      <div className="import-select-tools">
        <label><input type="checkbox" checked={eligible.length > 0 && eligible.every(i => selected.includes(i))}
          onChange={e => setSelected(e.target.checked ? eligible : [])} disabled={!eligible.length} /> Select all eligible ({eligible.length})</label>
        <span>{selected.length} selected · Income {usd(totals.income)} · Expenses {usd(totals.expenses)}</span>
      </div>
      <div className="transaction-table-wrap">
        <table className="transaction-table import-table"><thead><tr><th><span className="sr-only">Include</span></th><th>Date</th><th>Description</th><th>Category</th><th>Type</th><th className="align-right">Amount</th><th>Status</th></tr></thead>
          <tbody>{preview.rows.map(row => <tr key={row.index}>
            <td><input aria-label={`Import statement row ${row.index + 1}`} type="checkbox" checked={selected.includes(row.index)} disabled={!canImport(row) || busy} onChange={() => toggle(row.index)}/></td>
            <td>{row.date || "—"}</td>
            <td className="import-description">{row.description || "Invalid row"}</td>
            <td>{canImport(row) ? <input aria-label={`Category for row ${row.index + 1}`} maxLength={100} value={categories[String(row.index)] ?? row.category}
              onChange={e => setCategories(previous => ({...previous, [row.index]: e.target.value}))}/> : <span className="muted">{row.category}</span>}</td>
            <td><span className={`kind-tag ${row.kind}`}>{row.kind}</span></td>
            <td className="align-right">{row.amount}</td>
            <td><span className={`import-status ${row.error ? "invalid" : row.needs_review ? "review" : row.duplicate ? "duplicate" : "ready"}`}>
              {row.error || (row.needs_review ? "Possible transfer" : row.duplicate ? "Duplicate" : "Ready")}</span></td>
          </tr>)}</tbody>
        </table>
      </div>
      <div className="import-footer"><p className="quiet-note">Only checked rows will be saved. You can edit the suggested category before confirming.</p>
        <button className="primary-button" type="button" onClick={handleCommit} disabled={busy || selected.length === 0}>
          <CheckCircle2 size={17}/>{busy ? "Importing..." : `Import ${selected.length} transaction${selected.length === 1 ? "" : "s"}`}
        </button>
      </div>
    </Panel>}

    <dialog className={styles.dialog} ref={uploadDialog} aria-labelledby="upload-dialog-title" onCancel={event => { if (busy) event.preventDefault(); }}>
      <div className={styles.dialogContent}>
        <div className={styles.dialogHeader}>
          <div>
            <h2 id="upload-dialog-title">Upload your bank statement</h2>
            <p>Choose a PDF or CSV statement to preview. Nothing is imported automatically.</p>
          </div>
          <button type="button" className={styles.closeButton} onClick={() => uploadDialog.current?.close()} disabled={busy} aria-label="Close upload"><X size={19}/></button>
        </div>
        {loadingAccounts ? <Loading label="Checking your accounts..."/> : accounts.length === 0 ?
          <div className={styles.noAccounts}>
            <p>Create an account before importing transactions.</p>
            <Link href="/accounts" className="secondary-button" onClick={() => uploadDialog.current?.close()}>Go to Accounts <ArrowRight size={15}/></Link>
          </div> :
          <form className={`field-stack ${styles.uploadForm}`} onSubmit={handlePreview}>
            {formError && <p className={styles.formError} role="alert">{formError}</p>}
            <label>Bank account
              <select required value={accountId} onChange={e => { setAccountId(e.target.value); clearPreview(); }}>
                <option value="">Choose an account</option>
                {accounts.filter(a => a.currency === "USD").map(a =>
                  <option key={a.id} value={a.id}>{a.name} · {a.account_type}</option>)}
              </select>
            </label>
            <label>Bank statement (CSV or PDF)
              <input key={fileVersion} type="file" accept=".csv,.pdf,text/csv,application/pdf" required onChange={e => { setFile(e.target.files?.[0] || null); clearPreview(); }} />
            </label>
            <label>How does your bank show positive amounts?
              <select value={sign} onChange={e => { setSign(e.target.value as typeof sign); clearPreview(); }}>
                <option value="positive_income">Positive = money in, negative = money out</option>
                <option value="positive_expense">Positive = money out, negative = money in</option>
              </select>
            </label>
            <p className={styles.helpText}>CSV up to 2 MB · Text-based PDF up to 8 MB / 20 pages · USD · 1,000 rows max. Scanned PDFs are not supported yet.</p>
            <div className={styles.dialogFooter}>
              <button type="button" className="secondary-button" onClick={() => uploadDialog.current?.close()} disabled={busy}>Cancel</button>
              <button type="submit" className="primary-button" disabled={busy || !file || !accountId}>
                <Upload size={16}/>{busy ? "Previewing..." : "Preview statement"}
              </button>
            </div>
          </form>}
      </div>
    </dialog>

    <dialog className={`${styles.dialog} ${styles.guideDialog}`} ref={guideDialog} aria-labelledby="import-guide-title">
      <div className={styles.dialogContent}>
        <div className={styles.dialogHeader}>
          <div><h2 id="import-guide-title">Import guide</h2><p>Important information before uploading.</p></div>
          <button type="button" className={styles.closeButton} onClick={() => guideDialog.current?.close()} aria-label="Close import guide"><X size={19}/></button>
        </div>
        <div className={styles.guideSteps}>
          <div><strong>1. Select the correct account</strong><p>Imported transactions will be assigned to the account you choose.</p></div>
          <div><strong>2. Upload a CSV or readable PDF</strong><p>CSV: Date, Description, Amount (or Debit/Credit). PDF: a selectable-text transaction table with clearly labeled columns. Scanned or password-protected PDFs are not supported. CSV max 2 MB; PDF max 8 MB / 20 pages; up to 1,000 rows.</p></div>
          <div><strong>3. Check amount direction</strong><p>Choose whether positive amounts mean money in or money out. Debit/Credit columns are recognized automatically.</p></div>
          <div><strong>4. Review before saving</strong><p>Possible transfers, credit-card payments, invalid rows and suspected duplicates need careful review. Only selected eligible rows are saved.</p></div>
        </div>
        <p className={styles.guideCaution}>The uploaded statement is processed in memory rather than saved as a file. Importing does not reconcile account balances against your bank statement. Two legitimate identical purchases may be flagged as duplicates.</p>
        <div className={styles.dialogFooter}>
          <button type="button" className="secondary-button" onClick={() => guideDialog.current?.close()}>Close</button>
        </div>
      </div>
    </dialog>
  </div>;
}
