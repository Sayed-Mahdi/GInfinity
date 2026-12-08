"use client";
// "Your data" in Settings: download everything (ADM-02) or permanently delete the account (ADM-01).
// Uses the existing Panel / settings-info / field-stack / button styles; no new visual design.
import { Download, Trash2, Users } from "lucide-react";
import { useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { downloadMyData, privacyApi, type DeletionPreview } from "@/lib/api";
import { ErrorBanner, Panel } from "@/components/ui";

const OUTCOME: Record<string, string> = {
  transfer: "stays for the other members; ownership passes to",
  delete: "is deleted (no one else has joined it)",
  leave: "stays for the other members; you appear as “Former member”",
};

export function YourDataPanel() {
  const { signOut } = useAuth();
  const [busy, setBusy] = useState<"" | "export" | "preview" | "delete">("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [preview, setPreview] = useState<DeletionPreview | null>(null);
  const [phrase, setPhrase] = useState("");
  const [email, setEmail] = useState("");

  async function exportData() {
    setBusy("export"); setError(""); setNotice("");
    try {
      const { blob, filename } = await downloadMyData();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url; link.download = filename; document.body.appendChild(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setNotice("Your export has been downloaded. It contains private financial data, so store it securely.");
    } catch (e) { setError((e as Error).message); } finally { setBusy(""); }
  }

  async function startDeletion() {
    setBusy("preview"); setError(""); setNotice("");
    try { setPreview(await privacyApi.deletionPreview()); setPhrase(""); setEmail(""); }
    catch (e) { setError((e as Error).message); } finally { setBusy(""); }
  }

  async function confirmDeletion() {
    if (!preview) return;
    setBusy("delete"); setError("");
    try {
      const result = await privacyApi.deleteAccount(phrase.trim(), email.trim());
      window.alert(result.message);
      await signOut({ redirectUrl: "/login" });
      window.location.assign("/login");
    } catch (e) { setError((e as Error).message); setBusy(""); }
  }

  const ready = preview !== null && phrase.trim() === preview.confirmation_phrase
    && email.trim().toLowerCase() === preview.email.toLowerCase();

  return <Panel title="Your data" sub="Download a copy of everything, or close your account.">
    {error && <ErrorBanner message={error}/>}
    {notice && <p className="notice" role="status">{notice}</p>}
    <div className="settings-info"><Download size={21}/><div>
      <strong>Download your data</strong>
      <p>A ZIP file with your accounts, transactions, budgets, goals, investments, subscriptions, receipts, vault documents, reimbursements and the shared groups you belong to. Bank tokens and other secrets are never included.</p>
      <button type="button" className="secondary-button" disabled={busy !== ""} onClick={() => void exportData()}>
        <Download size={15}/> {busy === "export" ? "Preparing…" : "Download my data"}
      </button>
    </div></div>
    <div className="settings-info"><Trash2 size={21}/><div>
      <strong>Delete your account</strong>
      <p>Permanently erases your StalkMoney data and sign-in. This cannot be undone, so download your data first if you want a copy.</p>
      {!preview && <button type="button" className="secondary-button" disabled={busy !== ""} onClick={() => void startDeletion()}>
        <Trash2 size={15}/> {busy === "preview" ? "Checking…" : "Delete my account…"}
      </button>}
      {preview && preview.staff_account && <p className="notice" role="status">This is a staff account. Ask the platform owner to remove your staff role before deleting it.</p>}
      {preview && !preview.staff_account && <form className="field-stack" onSubmit={e => { e.preventDefault(); if (ready) void confirmDeletion(); }}>
        <p>This will permanently delete: {Object.entries(preview.records).filter(([, n]) => n > 0).map(([label, n]) => `${n} ${label.toLowerCase()}`).join(", ") || "your empty workspace"}.</p>
        {preview.split_groups.length > 0 && <div>
          <p><Users size={14}/> Shared Split groups:</p>
          <ul>{preview.split_groups.map(g => <li key={g.group_id}><strong>{g.name}</strong> {OUTCOME[g.outcome]}{g.new_owner ? ` ${g.new_owner}` : ""}.</li>)}</ul>
        </div>}
        <label>Type {preview.confirmation_phrase} to confirm
          <input value={phrase} onChange={e => setPhrase(e.target.value)} autoComplete="off" placeholder={preview.confirmation_phrase}/></label>
        <label>Your account email
          <input type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="off" placeholder={preview.email}/></label>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button type="button" className="secondary-button" disabled={busy === "delete"} onClick={() => setPreview(null)}>Keep my account</button>
          <button type="submit" className="primary-button" disabled={!ready || busy === "delete"}>
            <Trash2 size={15}/> {busy === "delete" ? "Deleting…" : "Permanently delete my account"}
          </button>
        </div>
      </form>}
    </div></div>
  </Panel>;
}
