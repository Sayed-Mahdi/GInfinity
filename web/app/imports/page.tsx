"use client";

import { ArrowRight, CheckCircle2, FileText, RefreshCw, ShieldCheck, UploadCloud } from "lucide-react";
import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { api, type ImportPreview } from "@/lib/api";
import { usd } from "@/lib/format";
import type { Account } from "@/lib/types";
import { Empty, ErrorBanner, Loading, PageTitle, Panel } from "@/components/ui";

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

  useEffect(() => {
    let live = true;
    api.accounts().then((result) => {
      if (!live) return;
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
    if (!file || !accountId) throw new Error("Select a CSV and an account first.");
    data.append("file", file);
    data.append("account_id", accountId);
    data.append("sign", sign);
    return data;
  }

  async function handlePreview(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setSuccess(""); setPreview(null);
    try {
      const result = await api.previewImport(formData());
      setPreview(result);
      setSelected(result.rows.filter(canImport).map(r => r.index));
      setCategories({});
    } catch (e) { setError((e as Error).message); }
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
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }

  const eligible = preview?.rows.filter(canImport).map(r => r.index) || [];
  function toggle(index: number) {
    setSelected(current => current.includes(index) ? current.filter(i => i !== index) : [...current, index]);
  }

  return <div className="page-stack">
    <PageTitle eyebrow="MONEY / IMPORT STATEMENT" title="Import your activity."
      subtitle="Upload a USD CSV, review every transaction, then add the ones you approve." />

    {error && <ErrorBanner message={error}/>}
    {success && <div className="import-success" role="status"><CheckCircle2 size={18}/><span>{success}</span><Link href="/transactions">View transactions <ArrowRight size={15}/></Link></div>}

    <div className="import-top-grid">
      <Panel title="1. Select a statement" sub="The file is processed in memory; the raw CSV is not saved.">
        {loadingAccounts ? <Loading label="Checking your accounts..."/> : accounts.length === 0 ?
          <Empty text="Create an account first" sub="Your imported transactions need a destination account."/> :
          <form className="field-stack" onSubmit={handlePreview}>
            <label>Account
              <select required value={accountId} onChange={e => { setAccountId(e.target.value); clearPreview(); }}>
                <option value="">Choose an account</option>
                {accounts.filter(a => a.currency === "USD").map(a =>
                  <option key={a.id} value={a.id}>{a.name} · {a.account_type}</option>)}
              </select>
            </label>
            <label>Transaction CSV
              <input type="file" accept=".csv,text/csv" required onChange={e => { setFile(e.target.files?.[0] || null); clearPreview(); }}/>
            </label>
            <label>How does your bank show positive amounts?
              <select value={sign} onChange={e => { setSign(e.target.value as typeof sign); clearPreview(); }}>
                <option value="positive_income">Positive = money in, negative = money out</option>
                <option value="positive_expense">Positive = money out, negative = money in</option>
              </select>
            </label>
            <p className="quiet-note">Debit/Credit columns are recognized automatically. CSV only · USD · up to 2 MB or 1,000 rows. No bank password required.</p>
            <button className="primary-button" type="submit" disabled={busy || !file || !accountId}>
              <UploadCloud size={17}/> {busy ? "Analyzing statement..." : "Preview statement"}
            </button>
          </form>}
        {!loadingAccounts && !accounts.length && <p className="import-link"><Link href="/accounts">Add your first account <ArrowRight size={15}/></Link></p>}
      </Panel>
      <Panel title="2. Review before saving" sub="Your financial records remain under your own login.">
        <div className="import-steps">
          <div><FileText size={21}/><span><strong>Import supported formats</strong><small>Date, Description, Amount — or separate Debit and Credit columns</small></span></div>
          <div><ShieldCheck size={21}/><span><strong>Review unusual activity</strong><small>Likely transfers and credit-card payments are held for manual review.</small></span></div>
          <div><RefreshCw size={21}/><span><strong>Avoid importing twice</strong><small>Previously imported matching rows are skipped for the same account.</small></span></div>
        </div>
        <p className="quiet-note">Bank account balances are not reconciled against statement balances. Duplicate detection uses transaction details and may flag two legitimate identical purchases; review the preview carefully.</p>
      </Panel>
    </div>

    {preview && <Panel title="3. Confirm transactions" sub="Review the rows, adjust categories, and choose exactly what to save. This does not alter your dashboard layout."
      action={<button type="button" className="secondary-button" onClick={clearPreview}>Start over</button>}>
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
            <td><input aria-label={`Import CSV row ${row.index + 1}`} type="checkbox" checked={selected.includes(row.index)} disabled={!canImport(row) || busy} onChange={() => toggle(row.index)}/></td>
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
  </div>;
}
