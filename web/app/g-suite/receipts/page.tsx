"use client";

import Link from "next/link";
import {
  ArrowLeft, ArrowRight, Check, CheckCircle2, FileImage, FileText, Link2,
  LoaderCircle, ScanLine, Search, ShieldCheck, Trash2, UploadCloud, X, UsersRound,
} from "lucide-react";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import {
  api, fetchSmartReceiptFile, type ReceiptLineItem, type ReceiptMatch, type ReceiptPreview, type SavedReceipt,
} from "@/lib/api";
import styles from "./receipts.module.css";

type Review = {
  merchant: string; purchase_date: string; total: string; tax: string;
  category: string; note: string; transaction_id: string; items: ReceiptLineItem[];
};
const emptyReview: Review = {
  merchant: "", purchase_date: "", total: "", tax: "", category: "Other", note: "", transaction_id: "", items: [],
};
const money = (value: string) => `$${Number(value || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function SmartReceiptsPage() {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [preview, setPreview] = useState<ReceiptPreview | null>(null);
  const [review, setReview] = useState<Review>(emptyReview);
  const [ledgerAction, setLedgerAction] =
    useState<"receipt_only" | "expense" | "income">("receipt_only");
  const [confirmSimilarExpense, setConfirmSimilarExpense] = useState(false);
  const [matches, setMatches] = useState<ReceiptMatch[]>([]);
  const [receipts, setReceipts] = useState<SavedReceipt[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SavedReceipt[] | null>(null);
  const [searchBusy, setSearchBusy] = useState(false);
  const [rescanBusy, setRescanBusy] = useState(false);
  const [viewing, setViewing] = useState<SavedReceipt | null>(null);
  const [editingItems, setEditingItems] = useState(false);
  const [savedItemDraft, setSavedItemDraft] = useState<ReceiptLineItem[]>([]);
  const [savingItems, setSavingItems] = useState(false);
  const [fileUrl, setFileUrl] = useState("");
  const [fileMime, setFileMime] = useState("");
  const [viewerBusy, setViewerBusy] = useState(false);
  const [viewerError, setViewerError] = useState("");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [matching, setMatching] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    api.listSmartReceipts().then(data => { if (active) setReceipts(data); })
      .catch((e: Error) => { if (active) setError(e.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const query = searchQuery.trim();
    if (query.length < 2) { setSearchResults(null); setSearchBusy(false); return; }
    let active = true;
    const timer = setTimeout(() => {
      setSearchBusy(true);
      api.searchSmartReceipts(query)
        .then(result => { if (active) setSearchResults(result); })
        .catch((exc: Error) => { if (active) { setSearchResults([]); setError(exc.message); } })
        .finally(() => { if (active) setSearchBusy(false); });
    }, 300);
    return () => { active = false; clearTimeout(timer); };
  }, [searchQuery]);

  useEffect(() => {
    if (!file || file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
      setPreviewUrl("");
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    if (!viewing) return;
    setSavedItemDraft(viewing.items ?? []);
    setEditingItems(false);
    if (dialogRef.current && !dialogRef.current.open) dialogRef.current.showModal();

    let active = true;
    let objectUrl = "";
    setViewerBusy(true);
    setViewerError("");
    setFileUrl("");

    fetchSmartReceiptFile(viewing.id)
      .then(blob => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setFileMime(blob.type);
        setFileUrl(objectUrl);
      })
      .catch((error: Error) => {
        if (active) setViewerError(error.message);
      })
      .finally(() => {
        if (active) setViewerBusy(false);
      });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [viewing]);

  function changeFile(event: ChangeEvent<HTMLInputElement>) {
    setFile(event.target.files?.[0] ?? null);
    setPreview(null);
    setReview(emptyReview);
    setLedgerAction("receipt_only");
    setConfirmSimilarExpense(false);
    setMatches([]);
    setError(""); setNotice("");
  }

  async function scan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || busy) return;
    setBusy(true); setError(""); setNotice(""); setMatches([]);
    try {
      const body = new FormData();
      body.append("file", file);
      const data = await api.previewSmartReceipt(body);
      setPreview(data);
      setReview({ ...emptyReview, ...data.suggestions, items: data.suggestions.items ?? [], note: "", transaction_id: "" });
      if (data.already_saved) setError("You've already saved this receipt. Choose another file.");
    } catch (e) { setPreview(null); setError((e as Error).message); }
    finally { setBusy(false); }
  }

  function setField<K extends keyof Review>(key: K, value: Review[K]) {
    setReview(old => ({ ...old, [key]: value,
      ...(key === "total" || key === "purchase_date" ? { transaction_id: "" } : {}) }));
    if (key === "total" || key === "purchase_date") setMatches([]);
    setNotice("");
  }

  function editItem(index: number, patch: Partial<ReceiptLineItem>) {
    setReview(old => ({
      ...old,
      items: old.items.map((item, i) =>
        i === index ? { ...item, ...patch } : item
      ),
    }));
  }

  function addItem() {
    setReview(old => ({
      ...old,
      items: old.items.length >= 80 ? old.items : [
        ...old.items,
        { name: "", quantity: "1", price: null },
      ],
    }));
  }

  function removeItem(index: number) {
    setReview(old => ({
      ...old,
      items: old.items.filter((_, i) => i !== index),
    }));
  }

  function chooseLedger(mode: "receipt_only" | "expense" | "income") {
    setLedgerAction(mode);
    setConfirmSimilarExpense(false);
    setReview(old => ({ ...old, transaction_id: "" }));
    setMatches([]);
  }

  async function findMatches() {
    if (!review.total || !review.purchase_date || Number(review.total) <= 0) {
      setError("Enter the receipt date and total first."); return;
    }
    setMatching(true); setError("");
    try {
      const result = await api.smartReceiptMatches(review.total, review.purchase_date);
      setMatches(result);
      setNotice(result.length ? "Select a purchase only if you're sure it matches." : "No same-amount purchases found within seven days. You can still save this receipt unlinked.");
    } catch (e) { setError((e as Error).message); }
    finally { setMatching(false); }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || !preview || preview.already_saved || busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const body = new FormData();
      body.append("file", file);
      body.append("data", JSON.stringify({
        sha256: preview.sha256,
        merchant: review.merchant.trim(), purchase_date: review.purchase_date,
        total: review.total, tax: review.tax ? review.tax : null,
        category: review.category.trim(), note: review.note.trim() || null,
        transaction_id: review.transaction_id ? Number(review.transaction_id) : null,
        ledger_action: ledgerAction,
        confirm_similar_expense: confirmSimilarExpense,
        items: review.items.map(item => ({
          name: item.name.trim(),
          quantity: item.quantity || null,
          price: item.price || null,
        })),
      }));
      const added = await api.saveSmartReceipt(body);
      setReceipts(old => [added, ...old]);
      setFile(null); setPreview(null); setReview(emptyReview); setMatches([]);
      setNotice(ledgerAction === "expense"
        ? "Receipt saved and a new expense was added."
        : ledgerAction === "income"
          ? "Receipt saved and a new income transaction was added."
          : added.transaction_id
            ? "Receipt saved and linked to an existing expense."
            : "Receipt saved without changing your financial totals.");
      setLedgerAction("receipt_only");
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }

  async function restoreOriginalFile(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0];
    event.target.value = "";
    if (!viewing || !selected) return;
    setViewerBusy(true); setViewerError("");
    try {
      const body = new FormData();
      body.append("file", selected);
      const updated = await api.attachSmartReceiptFile(viewing.id, body);
      setReceipts(old => old.map(item => item.id === updated.id ? updated : item));
      setViewing(updated);
      setNotice("Original receipt file restored.");
    } catch (exc) {
      setViewerError(exc instanceof Error ? exc.message : "Couldn't restore original receipt.");
    } finally { setViewerBusy(false); }
  }

  async function rescanOriginal() {
    if (!viewing || !viewing.has_file || rescanBusy) return;
    setRescanBusy(true); setViewerError("");
    try {
      const result = await api.rescanSmartReceipt(viewing.id);
      if (!result.suggestions.items?.length) {
        setViewerError("AI couldn't confidently identify products. Your saved receipt was not changed.");
        return;
      }
      setSavedItemDraft(result.suggestions.items);
      setEditingItems(true);
      setViewerError(result.warnings.slice(0, 2).join(" "));
      setNotice("AI suggestions loaded into the editor. Review them and select Save corrected products to keep changes.");
    } catch (exc) {
      setViewerError(exc instanceof Error ? exc.message : "Couldn't re-scan the receipt.");
    } finally { setRescanBusy(false); }
  }

  async function saveItemCorrections() {
    if (!viewing || savingItems) return;
    setSavingItems(true); setViewerError("");
    try {
      const result = await api.updateSmartReceiptItems(viewing.id, savedItemDraft);
      setReceipts(old => old.map(item => item.id === result.id ? result : item));
      setViewing(result);
      setEditingItems(false);
      setNotice("Product corrections saved. G will use the updated names.");
    } catch (exc) {
      setViewerError(exc instanceof Error ? exc.message : "Couldn't update the products.");
    } finally { setSavingItems(false); }
  }

  async function remove(receipt: SavedReceipt) {
    if (!window.confirm(`Delete saved receipt details for ${receipt.merchant}? The bank transaction will not be deleted.`)) return;
    setError(""); setNotice("");
    try {
      await api.deleteSmartReceipt(receipt.id);
      setReceipts(old => old.filter(r => r.id !== receipt.id));
      setNotice("Receipt details deleted. Your transactions are unchanged.");
    } catch (e) { setError((e as Error).message); }
  }

  return <div className={styles.page}>
    <Link className={styles.back} href="/g-suite"><ArrowLeft size={15}/> Back to G Suite</Link>
    <header className={styles.hero}>
      <div>
        <div className={styles.eyebrow}><ScanLine size={16}/> G SUITE / SMART RECEIPTS</div>
        <h1>Every receipt, <em>understood.</em></h1>
        <p>Scan a receipt, verify its details, and connect it to a purchase you already made.</p>
      </div>
      <div className={styles.heroMark} aria-hidden="true">∞</div>
    </header>
    {error && <div role="alert" className={styles.error}><X size={17}/>{error}</div>}
    {notice && <div role="status" className={styles.success}><CheckCircle2 size={18}/>{notice}</div>}

    <div className={styles.columns}>
      <section className={styles.panel} aria-labelledby="upload-heading">
        <div className={styles.panelHeader}><span className={styles.step}>01</span><div><h2 id="upload-heading">Scan a receipt</h2><p>JPG, PNG, WEBP or PDF · up to 5 MB</p></div></div>
        <form onSubmit={scan} className={styles.uploadForm}>
          <label className={`${styles.drop} ${file ? styles.dropSelected : ""}`}>
            <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf,.jpg,.jpeg,.png,.webp,.pdf" onChange={changeFile} aria-label="Choose receipt image or PDF" />
            {previewUrl ? <img className={styles.thumbnail} src={previewUrl} alt="Selected receipt preview" /> :
              <div className={styles.uploadIcon}>{file?.name.toLowerCase().endsWith(".pdf") ? <FileText size={28}/> : <UploadCloud size={29}/>}</div>}
            <strong>{file ? file.name : "Choose your receipt"}</strong>
            <span>{file ? `${(file.size / 1024).toFixed(0)} KB · Click to change` : "Click to browse from your device"}</span>
          </label>
          <button className={styles.primary} type="submit" disabled={!file || busy}>
            {busy ? <LoaderCircle className={styles.spin} size={17}/> : <ScanLine size={17}/>}
            {busy ? "Reading receipt…" : "Extract details"}<ArrowRight size={17}/>
          </button>
        </form>
        <div className={styles.privacy}><ShieldCheck size={18}/><p><strong>Local and private.</strong> Extraction runs using tools installed in Ubuntu. Your image or PDF is saved locally only when you approve the receipt. Review all AI suggestions before saving.</p></div>
      </section>

      <section className={styles.panel} aria-labelledby="review-heading">
        <div className={styles.panelHeader}><span className={styles.step}>02</span><div><h2 id="review-heading">Review & connect</h2><p>{preview ? "Please verify every suggested value." : "Your extracted details will appear here."}</p></div></div>
        {!preview ? <div className={styles.waiting}><div className={styles.waitIcon}><FileImage size={30}/></div><strong>Ready when you are.</strong><span>Upload a receipt to begin. Nothing is saved until you approve it.</span></div> :
          <form className={styles.reviewForm} onSubmit={save}>
            <p className={styles.scanNotice}>{preview.extraction_notice}</p>
            <div className={styles.fieldGrid}>
              <label className={styles.wide}>Merchant <input required minLength={2} maxLength={120} value={review.merchant} placeholder="Store or business" onChange={e => setField("merchant", e.target.value)}/></label>
              <label>Purchase date <input required type="date" value={review.purchase_date} onChange={e => setField("purchase_date", e.target.value)} /></label>
              <label>Total (USD) <input required type="number" min="0.01" max="9999999999999999" step="0.01" value={review.total} placeholder="0.00" onChange={e => setField("total", e.target.value)}/></label>
              <label>Sales tax (optional) <input type="number" min="0" step="0.01" value={review.tax} placeholder="0.00" onChange={e => setField("tax", e.target.value)}/></label>
              <label>Category <input required maxLength={100} value={review.category} onChange={e => setField("category", e.target.value)}/></label>
              <label className={styles.wide}>Note (optional) <input maxLength={500} value={review.note} placeholder="Any detail worth remembering" onChange={e => setField("note", e.target.value)}/></label>
            </div>
            <div style={{ marginTop: 24, marginBottom: 24 }}>
              <div style={{
                display: "flex", justifyContent: "space-between",
                alignItems: "center", gap: 12, marginBottom: 12
              }}>
                <div>
                  <strong>Products on receipt</strong>
                  <p className={styles.fineprint}>
                    Review detected items or enter missing products manually.
                  </p>
                </div>
                <button
                  type="button"
                  className={styles.secondary}
                  disabled={review.items.length >= 80}
                  onClick={addItem}>
                  + Add item
                </button>
              </div>

              {review.items.length === 0 &&
                <p className={styles.fineprint}>
                  No products detected. You can add them manually.
                </p>}

              {review.items.map((item, index) =>
                <div key={index} style={{
                  display: "flex", flexWrap: "wrap",
                  alignItems: "end", gap: 10, marginBottom: 12
                }}>
                  <label style={{ flex: "3 1 180px" }}>
                    Product
                    <input
                      required minLength={2} maxLength={160}
                      value={item.name}
                      placeholder="Product name"
                      onChange={e => editItem(index, { name: e.target.value })}
                    />
                  </label>
                  <label style={{ flex: "1 1 75px" }}>
                    Quantity
                    <input
                      type="number" min="0.01" step="0.01"
                      value={item.quantity ?? ""}
                      onChange={e => editItem(index, { quantity: e.target.value })}
                    />
                  </label>
                  <label style={{ flex: "1 1 100px" }}>
                    Price ($)
                    <input
                      type="number" min="0" step="0.01"
                      value={item.price ?? ""}
                      onChange={e => editItem(index, { price: e.target.value })}
                    />
                  </label>
                  <button
                    type="button"
                    className={styles.secondary}
                    aria-label={`Remove product ${index + 1}`}
                    onClick={() => removeItem(index)}>
                    <X size={15}/> Remove
                  </button>
                </div>
              )}
            </div>

            <fieldset style={{
              margin: "22px 0", padding: 16,
              borderRadius: 12, border: "1px solid #7776"
            }}>
              <legend>How should this receipt be saved?</legend>
              {([
                ["receipt_only", "Receipt only"],
                ["expense", "Add as Expense"],
                ["income", "Add as Income"]
              ] as const).map(([value, label]) =>
                <label key={value} style={{
                  display: "flex", gap: 10, alignItems: "center",
                  margin: "12px 0", cursor: "pointer"
                }}>
                  <input
                    type="radio"
                    name="ledger_action"
                    checked={ledgerAction === value}
                    onChange={() => chooseLedger(value)}
                  />
                  {label}
                </label>
              )}
              <small>
                Choose Receipt only if this purchase is already in your transactions.
              </small>
              {ledgerAction === "expense" && <label style={{ display: "flex", gap: 10, marginTop: 12, alignItems: "start" }}>
                <input type="checkbox" checked={confirmSimilarExpense}
                  onChange={e => setConfirmSimilarExpense(e.target.checked)}/>
                <span style={{ fontSize: 12 }}>Create a separate expense even if an expense with the same amount and a nearby date already exists.</span>
              </label>}
            </fieldset>

            {ledgerAction === "receipt_only" && <>
            <div className={styles.matchHeader}><div><strong>Match a transaction</strong><span>Optional · same total, within 7 days</span></div><button type="button" className={styles.secondary} disabled={matching || !review.total || !review.purchase_date} onClick={findMatches}>{matching ? <LoaderCircle size={16} className={styles.spin}/> : <Search size={16}/>} Find matches</button></div>
            {matches.length > 0 && <div className={styles.matchList}><label className={styles.match}><input type="radio" name="transaction" checked={review.transaction_id === ""} onChange={() => setField("transaction_id", "")}/><span>Save without linking</span></label>
              {matches.map(match => <label className={styles.match} key={match.id}><input type="radio" name="transaction" checked={review.transaction_id === String(match.id)} onChange={() => setField("transaction_id", String(match.id))}/><span><strong>{match.description}</strong><small>{match.date} · {match.category}</small></span><b>{money(match.amount)}</b></label>)}
            </div>}
            </>}
            <button className={styles.primary} type="submit" disabled={busy || preview.already_saved}>{busy ? <LoaderCircle className={styles.spin} size={17}/> : <Check size={18}/>} {busy ? "Saving…" : "Save reviewed receipt"}</button>
            <p className={styles.fineprint}>Choose Expense or Income to create a transaction, or Receipt only to leave your totals unchanged.</p>
          </form>}
      </section>
    </div>

    <section className={styles.saved} aria-labelledby="saved-heading">
      <div className={styles.savedHeader}><div><div className={styles.eyebrow}>YOUR WORKSPACE</div><h2 id="saved-heading">Saved receipts <span>{receipts.length}</span></h2></div><Link href="/transactions" className={styles.viewLink}>View transactions <ArrowRight size={15}/></Link></div>
      <div className="gi-v090-searchbar">
        <Search size={18} aria-hidden="true"/>
        <input aria-label="Search saved receipts and products" type="search"
          placeholder="Search stores, products or notes across all dates…"
          maxLength={80} value={searchQuery} onChange={e => setSearchQuery(e.target.value)}/>
        {searchBusy && <LoaderCircle size={16} className={styles.spin} aria-label="Searching"/>}
      </div>
      {searchQuery.trim().length >= 2 && searchResults !== null &&
        <p className="gi-v090-searchcount">{searchResults.length} matching receipt{searchResults.length === 1 ? "" : "s"}{searchResults.length === 50 ? " (first 50)" : ""}</p>}
      {loading ? <p className={styles.empty}>Loading your receipts…</p> : (searchResults ?? receipts).length === 0 ?
        <div className={styles.empty}><FileImage size={24}/><strong>{searchQuery.trim().length >= 2 ? "No matching receipts" : "No receipts saved yet"}</strong><span>{searchQuery.trim().length >= 2 ? "Try a merchant or product name." : "Once reviewed, your receipts appear here."}</span></div> :
        <div className={styles.savedList}>{(searchResults ?? receipts).map(receipt => <div className={styles.savedRow} key={receipt.id}>
          <div className={styles.savedIcon}><FileText size={19}/></div>
          <button type="button"
            className={styles.savedName}
            onClick={() => setViewing(receipt)}
            aria-label={`Open saved receipt from ${receipt.merchant}`}
            style={{ background: "transparent", border: 0, padding: 0, color: "inherit", textAlign: "left", cursor: "pointer" }}>
            <strong>{receipt.merchant}</strong>
            <span>{receipt.purchase_date} · {receipt.category} · {receipt.has_file ? "View receipt" : "View saved details (original unavailable)"}</span>
          </button>
          <div className={styles.savedAmount}><strong>{money(receipt.total)}</strong><span>{receipt.transaction_id ? <><Link2 size={12}/> Linked to transaction</> : "Receipt only · no expense added"}</span></div>
          <Link href={`/g-suite/split?receipt=${receipt.id}`} className={styles.secondary} title={`Split receipt from ${receipt.merchant}`} style={{ minHeight: 32, fontSize: 11, padding: "5px 8px" }}><UsersRound size={14}/> Split</Link>
          <button className={styles.delete} type="button" onClick={() => remove(receipt)} aria-label={`Delete receipt for ${receipt.merchant}`} title="Delete saved details"><Trash2 size={17}/></button>
        </div>)}</div>}
    </section>

    {viewing && <dialog
      ref={dialogRef}
      onClose={() => setViewing(null)}
      aria-label={`Receipt from ${viewing.merchant}`}
      style={{
        width: "min(860px, 92vw)", maxHeight: "90vh",
        padding: 24, border: "1px solid #62666c", borderRadius: 16,
        background: "#151719", color: "#f5f5f7",
        boxShadow: "0 24px 80px #0009"
      }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16 }}>
        <h2 style={{ margin: 0 }}>{viewing.merchant}</h2>
        <button type="button" onClick={() => dialogRef.current?.close()}
          style={{ padding: "8px 14px", cursor: "pointer", borderRadius: 8 }}>
          Close
        </button>
      </div>
      <p>{viewing.purchase_date} · {viewing.category} · {money(viewing.total)}</p>
      {!viewing.has_file && <label style={{ display: "block", margin: "12px 0", fontSize: 13 }}>
        Older receipt: original image unavailable. To restore it, select the exact file you scanned originally.
        <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf"
          disabled={viewerBusy} onChange={event => void restoreOriginalFile(event)}
          style={{ display: "block", marginTop: 8 }}/>
      </label>}
      <div style={{ display: "flex", gap: 10, marginBottom: 12 }}>
        {viewing.has_file && <button type="button" className={styles.secondary}
          disabled={rescanBusy} onClick={() => void rescanOriginal()}>
          {rescanBusy ? "AI scanning…" : "Re-scan products with AI"}
        </button>}
        <button type="button" className={styles.secondary}
          onClick={() => setEditingItems(value => !value)}>
          {editingItems ? "Cancel corrections" : "Correct product names"}
        </button>
      </div>
      {editingItems && <section style={{ marginBottom: 20 }}>
        <h3>Edit products</h3>
        {savedItemDraft.map((item, index) => <div key={index} style={{ display: "flex", gap: 9, marginBottom: 9 }}>
          <input aria-label={`Product name ${index + 1}`} style={{ flex: 3, minWidth: 0 }}
            minLength={2} maxLength={160} value={item.name}
            onChange={event => setSavedItemDraft(old => old.map((entry, i) => i === index ? { ...entry, name: event.target.value } : entry))}/>
          <input aria-label={`Product price ${index + 1}`} style={{ flex: 1, minWidth: 0 }}
            type="number" min="0" step="0.01" value={item.price ?? ""}
            onChange={event => setSavedItemDraft(old => old.map((entry, i) => i === index ? { ...entry, price: event.target.value } : entry))}/>
          <button type="button" className={styles.secondary} aria-label={`Remove product ${index + 1}`}
            onClick={() => setSavedItemDraft(old => old.filter((_, i) => i !== index))}>Remove</button>
        </div>)}
        <div style={{ display: "flex", gap: 10 }}>
          <button type="button" className={styles.secondary} disabled={savedItemDraft.length >= 80}
            onClick={() => setSavedItemDraft(old => [...old, { name: "", quantity: "1", price: null }])}>
            Add product
          </button>
          <button type="button" className={styles.primary} disabled={savingItems || savedItemDraft.some(item => item.name.trim().length < 2)}
            onClick={() => void saveItemCorrections()}>
            {savingItems ? "Saving…" : "Save corrected products"}
          </button>
        </div>
      </section>}
      {!editingItems && viewing.items?.length > 0 && <section style={{ marginBottom: 20 }}>
        <h3>Purchased items</h3>
        {viewing.items.map((item, index) =>
          <div key={index} style={{
            display: "flex", justifyContent: "space-between",
            gap: 12, padding: "8px 0",
            borderBottom: "1px solid #444"
          }}>
            <span>{item.name} · Qty {item.quantity ?? "—"}</span>
            <strong>{item.price !== null ? money(item.price) : "—"}</strong>
          </div>
        )}
      </section>}
      {viewerBusy && <p>Opening receipt…</p>}
      {viewerError && <p role="alert">{viewerError}</p>}
      {fileUrl && (fileMime.startsWith("image/")
        ? <img src={fileUrl} alt={`Original receipt from ${viewing.merchant}`}
            style={{ display: "block", width: "100%", maxHeight: "65vh", objectFit: "contain" }}/>
        : <iframe src={fileUrl} title="Original receipt PDF"
            style={{ width: "100%", height: "65vh", border: 0 }}/>)}
    </dialog>}
  </div>;
}
