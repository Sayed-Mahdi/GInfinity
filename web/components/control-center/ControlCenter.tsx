"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity, ArrowLeft, ArrowRight, CheckCircle2, CircleAlert,
  Clock3, Code2, Database, FileInput, GitBranch, HardDrive,
  RefreshCw, Server, Shield, ShieldCheck, UsersRound,
  WalletCards, ArrowLeftRight, ExternalLink,
} from "lucide-react";
import { request } from "@/lib/api";
import styles from "./ControlCenter.module.css";

type Mode = "admin" | "developer";
type AdminMetric = { key: string; label: string; value: number; detail: string };
type DailyActivity = { date: string; transactions: number; imports: number };
type AdminOverview = {
  generated_at: string;
  metrics: AdminMetric[];
  daily_activity: DailyActivity[];
};
type WorkspaceUser = {
  id: number; display_name: string; masked_email: string;
  clerk_linked: boolean; account_count: number; transaction_count: number;
};
type UsersResponse = { total: number; limit: number; offset: number; items: WorkspaceUser[] };
type DeveloperStatus = {
  generated_at: string; release: string; api_status: string;
  database_status: string; database_latency_ms: number;
  server_uptime_seconds: number; python_version: string;
  registered_api_routes: number; migration_version: string;
  package_versions: Record<string, string>;
  integration_config: { name: string; configured: boolean }[];
  notes: string;
};

const icons: Record<string, typeof UsersRound> = {
  users: UsersRound, linked: ShieldCheck, accounts: WalletCards,
  transactions: ArrowLeftRight, imports: FileInput, transfers: Activity,
};
const formatNumber = (n: number) => new Intl.NumberFormat("en-US").format(n);
const formattedTime = (value: string) => new Date(value).toLocaleString(undefined, {
  month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
});
const readableDuration = (secs: number) => {
  if (secs < 60) return `${secs}s`;
  if (secs < 3600) return `${Math.floor(secs / 60)}m`;
  return `${Math.floor(secs / 3600)}h ${Math.floor((secs % 3600) / 60)}m`;
};
const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

export function ControlCenter({ mode }: { mode: Mode }) {
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [users, setUsers] = useState<UsersResponse | null>(null);
  const [developer, setDeveloper] = useState<DeveloperStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        if (mode === "admin") {
          const [overviewResponse, userResponse] = await Promise.all([
            request<AdminOverview>("/api/control/admin/overview"),
            request<UsersResponse>(`/api/control/admin/users?limit=20&offset=${page * 20}`),
          ]);
          if (active) {
            setOverview(overviewResponse);
            setUsers(userResponse);
          }
        } else {
          const response = await request<DeveloperStatus>("/api/control/developer/status");
          if (active) setDeveloper(response);
        }
      } catch (cause: unknown) {
        if (active) setError(errorMessage(cause));
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, [mode, page, reloadKey]);

  const maxDay = useMemo(() => Math.max(1, ...(overview?.daily_activity.map(
    day => Math.max(day.transactions, day.imports)
  ) || [])), [overview]);

  const isAdmin = mode === "admin";
  const updated = isAdmin ? overview?.generated_at : developer?.generated_at;

  return (
    <main className={styles.root}>
      <div className={styles.inner}>
        <header className={styles.topbar}>
          <Link className={styles.back} href="/">
            <ArrowLeft size={15} aria-hidden="true" /> StalkMoney
          </Link>
          <div className={styles.toplinks}>
            <span className={styles.topPill}><Shield size={13} /> Restricted access</span>
            <Link href="/admin" className={`${styles.toplink} ${isAdmin ? styles.active : ""}`}>Admin</Link>
            <Link href="/developer" className={`${styles.toplink} ${!isAdmin ? styles.active : ""}`}>Developer</Link>
          </div>
        </header>

        <div className={styles.hero}>
          <div>
            <div className={styles.eyebrow}><span className={styles.dot} /> STALKMONEY / CONTROL CENTER <span className={styles.version}>v2.22</span></div>
            <h1 className={styles.title}>{isAdmin ? "Admin dashboard" : "Developer dashboard"}</h1>
            <p className={styles.subtitle}>{isAdmin
              ? "A private overview of platform workspaces, imports, and activity."
              : "A live, read-only view of the API, database, and service configuration."}</p>
          </div>
          <button className={styles.refresh} type="button" disabled={loading}
            onClick={() => setReloadKey(n => n + 1)}>
            <RefreshCw size={16} className={loading ? styles.spinning : ""} /> Refresh
          </button>
        </div>

        {updated && !error && <div className={styles.updated}><Clock3 size={13} /> Last checked {formattedTime(updated)}</div>}

        {error && <section className={styles.alert} role="alert">
          <CircleAlert size={22} />
          <div><strong>{error.includes("403") || error.toLowerCase().includes("access required")
            ? "You don't have access to this dashboard" : "Unable to load control center"}</strong>
            <p>{error}</p>
            <small>Roles are assigned on the FastAPI server using verified Clerk identities. No financial data was changed.</small>
          </div>
        </section>}

        {loading && !overview && !developer && !error && <div className={styles.loading}>Loading live StalkMoney data…</div>}

        {!error && isAdmin && overview && users && <>
          <div className={styles.sectionTop}>
            <h2>Platform overview</h2>
            <span className={styles.muted}>Live PostgreSQL counts</span>
          </div>
          <div className={styles.metricGrid}>
            {overview.metrics.map(metric => {
              const Icon = icons[metric.key] || Activity;
              return <div className={styles.metricCard} key={metric.key}>
                <div className={styles.metricTop}><span>{metric.label}</span><Icon size={18} /></div>
                <strong className={styles.metricNumber}>{formatNumber(metric.value)}</strong>
                <p>{metric.detail}</p>
              </div>;
            })}
          </div>

          <div className={styles.twoColumns}>
            <section className={styles.panel}>
              <div className={styles.panelHeader}><div><h2>Recorded activity</h2><p>Last 14 days · imported and recorded rows</p></div><Activity size={19} /></div>
              <div className={styles.legend}><span><i className={styles.transactionLegend} /> Transactions</span><span><i className={styles.importLegend} /> Imports</span></div>
              <div className={styles.chart} aria-label="14-day activity chart">
                {overview.daily_activity.map(day => <div className={styles.chartDay} key={day.date}
                  title={`${day.date}: ${day.transactions} transactions, ${day.imports} imports`}>
                  <div className={styles.bars}>
                    <span className={styles.transactionBar} style={{ height: `${(day.transactions / maxDay) * 100}%` }} />
                    <span className={styles.importBar} style={{ height: `${(day.imports / maxDay) * 100}%` }} />
                  </div>
                  <span className={styles.chartLabel}>{day.date.slice(8)}</span>
                </div>)}
              </div>
            </section>
            <section className={styles.panel}>
              <div className={styles.panelHeader}><div><h2>Privacy by design</h2><p>Safe operational access</p></div><ShieldCheck size={19} /></div>
              <div className={styles.noteList}>
                <div><CheckCircle2 size={18} /><span>Only verified Clerk identities on the server allowlist can access this page.</span></div>
                <div><CheckCircle2 size={18} /><span>No bank credentials, statement contents, or transaction descriptions are exposed.</span></div>
                <div><CheckCircle2 size={18} /><span>Administrative endpoints are read-only. No financial records are changed.</span></div>
              </div>
            </section>
          </div>

          <section className={styles.panel}>
            <div className={styles.panelHeader}><div><h2>Workspaces</h2><p>Member overview · emails are partially masked</p></div><UsersRound size={19} /></div>
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead><tr><th>Workspace</th><th>Login</th><th>Accounts</th><th>Transactions</th></tr></thead>
                <tbody>{users.items.map(item => <tr key={item.id}>
                  <td><strong>{item.display_name}</strong><small>#{item.id} · {item.masked_email}</small></td>
                  <td><span className={item.clerk_linked ? styles.okText : styles.muted}>{item.clerk_linked ? "Clerk linked" : "Local only"}</span></td>
                  <td>{formatNumber(item.account_count)}</td>
                  <td>{formatNumber(item.transaction_count)}</td>
                </tr>)}</tbody>
              </table>
              {users.items.length === 0 && <p className={styles.empty}>No workspaces to display.</p>}
            </div>
            <div className={styles.pagination}>
              <span>{users.total === 0 ? "0 workspaces" : `${users.offset + 1}–${Math.min(users.offset + users.items.length, users.total)} of ${formatNumber(users.total)}`}</span>
              <div>
                <button type="button" disabled={page === 0 || loading} onClick={() => setPage(n => Math.max(0, n - 1))}>Previous</button>
                <button type="button" disabled={loading || users.offset + users.items.length >= users.total} onClick={() => setPage(n => n + 1)}>Next <ArrowRight size={13} /></button>
              </div>
            </div>
          </section>
        </>}

        {!error && !isAdmin && developer && <>
          <div className={styles.sectionTop}><h2>Service health</h2><span className={styles.muted}>Live backend checks</span></div>
          <div className={styles.statusGrid}>
            <div className={styles.statusCard}><div><Server size={21} /><span>FastAPI server</span></div><strong className={styles.okText}>Online</strong><p>Uptime {readableDuration(developer.server_uptime_seconds)}</p></div>
            <div className={styles.statusCard}><div><Database size={21} /><span>PostgreSQL</span></div><strong className={styles.okText}>Connected</strong><p>Query latency {developer.database_latency_ms} ms</p></div>
            <div className={styles.statusCard}><div><Code2 size={21} /><span>Registered API routes</span></div><strong>{formatNumber(developer.registered_api_routes)}</strong><p>Current FastAPI application</p></div>
            <div className={styles.statusCard}><div><GitBranch size={21} /><span>Release</span></div><strong>{developer.release}</strong><p>Python {developer.python_version}</p></div>
          </div>

          <div className={styles.twoColumns}>
            <section className={styles.panel}>
              <div className={styles.panelHeader}><div><h2>Runtime dependencies</h2><p>Installed backend package versions</p></div><Code2 size={18} /></div>
              <div className={styles.kvList}>
                {Object.entries(developer.package_versions).map(([name, value]) => <div key={name}><span>{name}</span><code>{value}</code></div>)}
                <div><span>Database migration</span><code>{developer.migration_version}</code></div>
              </div>
            </section>
            <section className={styles.panel}>
              <div className={styles.panelHeader}><div><h2>Integration configuration</h2><p>Presence checks only · no secrets displayed</p></div><HardDrive size={18} /></div>
              <div className={styles.kvList}>
                {developer.integration_config.map(item => <div key={item.name}>
                  <span>{item.name}</span>
                  <span className={item.configured ? styles.okText : styles.muted}>
                    {item.configured ? "Configured" : "Not detected"}
                  </span>
                </div>)}
              </div>
              <p className={styles.hint}>Configured does not guarantee that an external provider is reachable.</p>
            </section>
          </div>
          <section className={styles.panel}>
            <div className={styles.panelHeader}><div><h2>Developer resources</h2><p>Local project utilities</p></div><Code2 size={18} /></div>
            <div className={styles.actions}>
              <a href="http://127.0.0.1:8003/docs" target="_blank" rel="noopener noreferrer"><Code2 size={18} /> FastAPI docs <ExternalLink size={14} /></a>
              <Link href="/transactions"><ArrowLeftRight size={18} /> Transactions page <ArrowRight size={14} /></Link>
              <Link href="/"><WalletCards size={18} /> Main dashboard <ArrowRight size={14} /></Link>
            </div>
            <p className={styles.hint}>{developer.notes}</p>
          </section>
        </>}
        <footer className={styles.footer}>STALKMONEY · INTERNAL CONTROL CENTER <span>Read-only release · v2.22</span></footer>
      </div>
    </main>
  );
}
