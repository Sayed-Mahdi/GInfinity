"use client";

import Script from "next/script";
import { useCallback, useEffect, useRef, useState } from "react";
import { Landmark, Link2, RefreshCw, Unlink } from "lucide-react";
import { AccountIdentityIcon } from "@/components/financial-identity";
import { request } from "@/lib/api";
import styles from "./plaid-connections.module.css";

interface PlaidLinkMetadata {
  institution: { name: string; institution_id: string } | null;
}
interface PlaidHandler { open: () => void; destroy: () => void; }
interface PlaidSdk {
  create: (args: {
    token: string;
    onSuccess: (publicToken: string, metadata: PlaidLinkMetadata) => void;
    onExit: (error: { display_message?: string } | null) => void;
    receivedRedirectUri?: string;
  }) => PlaidHandler;
}
declare global { interface Window { Plaid?: PlaidSdk; } }

export interface BankAccount {
  id: number; name: string; mask: string | null; type: string;
  subtype: string | null; currency: string;
  current_balance: string | null; available_balance: string | null;
  checked_at: string | null;
  /** Copy this account's transactions into Overview, Budgets, Analytics and G AI. */
  include_in_totals: boolean;
}
export interface Connection {
  id: number; institution: string; institution_id: string | null;
  last_checked_at: string | null;
  last_transactions_sync_at: string | null; accounts: BankAccount[];
  environment: "sandbox" | "production";
}
export interface BankTransaction {
  id: number; institution: string; name: string; merchant_name: string | null;
  amount: string; date: string; pending: boolean; category: string | null;
}

const checkedAt = (raw: string | null) => raw ? new Date(raw).toLocaleString() : "Not synced";
const oauthStorageKey = "ginfinity-v216-sandbox-oauth";

export interface PlaidSnapshot { configured: boolean; connections: Connection[]; transactions: BankTransaction[]; }

export function PlaidConnections({ onData, compact = false, refreshKey = 0 }: {onData?: (data: PlaidSnapshot) => void; compact?: boolean; refreshKey?: number}) {
  const [ready, setReady] = useState(false);
  const [configured, setConfigured] = useState(false);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const handlerRef = useRef<PlaidHandler | null>(null);

  const reload = useCallback(async () => {
    const [status, list, txs] = await Promise.all([
      request<{ configured: boolean }>("/api/plaid/status"),
      request<{ connections: Connection[] }>("/api/plaid/connections"),
      request<{ transactions: BankTransaction[] }>("/api/plaid/transactions?limit=50"),
    ]);
    setConfigured(status.configured);
    setConnections(list.connections);
    onData?.({configured:status.configured, connections:list.connections, transactions:txs.transactions});
  }, [onData]);
  useEffect(() => {
    if (!ready || !window.Plaid || !new URLSearchParams(window.location.search).has("oauth_state_id")) return;
    let state: {link_token: string; link_nonce: string} | null = null;
    try { state = JSON.parse(window.sessionStorage.getItem(oauthStorageKey) || "null"); }
    catch { /* Malformed state is not trusted. */ }
    if (!state?.link_token || !state.link_nonce) {
      setError("The test-bank authorization session expired. Start Connect test bank again.");
      return;
    }
    const stored = state;
    const handler = window.Plaid.create({
      token: stored.link_token,
      receivedRedirectUri: window.location.href,
      onSuccess: (publicToken, metadata) => {
        window.sessionStorage.removeItem(oauthStorageKey);
        window.history.replaceState({}, "", "/accounts");
        void finishConnect(publicToken, stored.link_nonce, metadata);
      },
      onExit: (exitError) => {
        window.sessionStorage.removeItem(oauthStorageKey);
        window.history.replaceState({}, "", "/accounts");
        setBusy(false);
        if (exitError?.display_message) setError(exitError.display_message);
      },
    });
    handlerRef.current = handler;
    handler.open();
    setBusy(true);
    // The SDK owns the session while OAuth is completing.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  useEffect(() => {
    let active = true;
    const fetchData = async () => {
      try {
        // This component loads only in the authenticated StalkMoney shell.
        await reload();
      } catch (cause) {
        if (active) setError((cause as Error).message);
      }
    };
    void fetchData();
    return () => { active = false; handlerRef.current?.destroy(); handlerRef.current = null; };
  }, [reload, refreshKey]);

  async function connectBank() {
    if (busy) return;
    if (!window.Plaid) { setError("Plaid Link is loading. Try again in a moment."); return; }
    setError(""); setMessage(""); setBusy(true);
    try {
      const data = await request<{link_token: string; link_nonce: string}>("/api/plaid/link-token", { method: "POST" });
      window.sessionStorage.setItem(oauthStorageKey, JSON.stringify(data));
      const handler = window.Plaid.create({
        token: data.link_token,
        onSuccess: (publicToken, metadata) => {
          void finishConnect(publicToken, data.link_nonce, metadata);
        },
        onExit: (exitError) => {
          window.sessionStorage.removeItem(oauthStorageKey);
          if (exitError?.display_message) setError(exitError.display_message);
          setBusy(false);
        },
      });
      handlerRef.current?.destroy();
      handlerRef.current = handler;
      handler.open();
    } catch (cause) {
      setBusy(false); setError((cause as Error).message);
    }
  }

  async function finishConnect(publicToken: string, linkNonce: string, metadata: PlaidLinkMetadata) {
    window.sessionStorage.removeItem(oauthStorageKey);
    try {
      const result = await request<{connected: boolean; warning: string | null}>("/api/plaid/exchange", {
        method: "POST",
        body: JSON.stringify({ public_token: publicToken, link_nonce: linkNonce,
          institution_name: metadata.institution?.name || "Linked institution",
          institution_id: metadata.institution?.institution_id || null }),
      });
      setMessage(result.warning || "Test bank linked. Select Sync to load transactions.");
      await reload();
    } catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  }

  async function syncBank(connectionId: number) {
    setBusy(true); setError(""); setMessage("");
    try {
      const result = await request<{message: string}>(`/api/plaid/connections/${connectionId}/sync`, { method: "POST" });
      await reload();
      setMessage(result.message);
    } catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  }
  async function disconnectBank(connectionId: number, institution: string) {
    if (!window.confirm(`Disconnect ${institution}? The simulated bank data will be removed from V2. Your manually entered accounts and transactions will remain unchanged.`)) return;
    setBusy(true); setError(""); setMessage("");
    try {
      await request(`/api/plaid/connections/${connectionId}`, { method: "DELETE" });
      await reload(); setMessage("Test bank disconnected. Manual records were not changed.");
    } catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  }

  if (compact) return <div className={styles.compactControl} aria-label="Manage Sandbox test bank connections">
    <Script src="https://cdn.plaid.com/link/v2/stable/link-initialize.js" strategy="afterInteractive" onReady={() => setReady(true)} onError={() => setError("Plaid Link could not load.")}/>
    <button type="button" className="secondary-button" onClick={() => void connectBank()} disabled={busy || !ready || !configured} title="Connect a simulated test bank, not a real institution"><Link2 size={13}/>{busy ? "Connecting…" : "Connect test bank"}</button>
    {error && <span className={styles.compactError} role="alert">{error}</span>}
    {message && <span className={styles.compactMessage} role="status">{message}</span>}
    {!configured && <span className={styles.compactMessage}>Sandbox unavailable</span>}
  </div>;

  return <section className={styles.section} aria-label="Plaid Sandbox test bank connections">
    <Script src="https://cdn.plaid.com/link/v2/stable/link-initialize.js" strategy="afterInteractive" onReady={() => setReady(true)} onError={() => setError("Plaid Link could not load.")}/>
    <div className={styles.heading}>
      <div className={styles.headerText}>
        <h2><Landmark size={16}/> Connected banks <span className={styles.sandbox}>SANDBOX</span></h2>
        <p>Read-only test bank connections · Cached balances · Excluded from manual finances</p>
      </div>
      <button type="button" className="primary-button" onClick={() => void connectBank()} disabled={busy || !ready || !configured}><Link2 size={14}/>{busy ? "Working…" : "Connect test bank"}</button>
    </div>
    {error && <p className={styles.error} role="alert">{error}</p>}
    {message && <p className={styles.notice} role="status">{message}</p>}
    {!configured && <p className={styles.hint}>Plaid Sandbox is not configured on this backend. See V2.16 setup instructions.</p>}
    {!connections.length ? <p className={styles.empty}>No test banks linked yet.</p> :
      <div className={styles.bankList}>
        {connections.map(connection => <div className={styles.bank} key={connection.id}>
          <div className={styles.bankIdentity}>
            <span className={styles.bankLogo}><AccountIdentityIcon name={connection.institution} accountType="checking"/></span>
            <div className={styles.bankLabel}><strong>{connection.institution}</strong><small>Last balance check: {checkedAt(connection.last_checked_at)}</small></div>
            <span className={styles.status}><i/> Linked test bank</span>
          </div>
          <div className={styles.bankActions}>
            <button type="button" className="secondary-button" disabled={busy} onClick={() => void syncBank(connection.id)}><RefreshCw size={14}/> Sync</button>
            <button type="button" className={styles.disconnect} disabled={busy} title={`Disconnect ${connection.institution}`} aria-label={`Disconnect ${connection.institution}`} onClick={() => void disconnectBank(connection.id, connection.institution)}><Unlink size={14}/></button>
          </div>
        </div>)}
      </div>}
  </section>;
}
