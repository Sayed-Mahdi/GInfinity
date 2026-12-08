"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity, AlertTriangle, BarChart3, Bug, CheckCircle2,
  ClipboardList, Clock3, Code2, CreditCard, Database, FileUp, Fingerprint,
  GitBranch, HeartPulse, Landmark, LockKeyhole, Plus, RefreshCcw,
  Search, ShieldCheck, Users, Wrench, XCircle,
} from "lucide-react";
import { request } from "@/lib/api";
import styles from "./OperationsConsole.module.css";

type Mode = "admin" | "developer";
type Screen = "overview" | "users" | "support" | "imports" | "incidents" | "audit" | "staff" | "billing" | "health" | "traffic" | "errors";
type ErrorGroup = {id:number;error_type:string;message:string;route_group:string;method:string;stack:string;occurrences:number;first_seen:string;last_seen:string;resolved_at:string|null};
type ErrorData = {items:ErrorGroup[];open:number;alerts:boolean;note:string};
type Paginated<T> = {items: T[]; total: number; limit: number; offset: number};
type UserRow = {id:number;display_name:string;masked_email:string;linked:boolean;accounts:number;transactions:number;suspended:boolean};
type UserDetail = {id:number;display_name:string;masked_email:string;linked:boolean;stats:Record<string,number|string|boolean|null>};
type CaseRow = {id:number;user_id:number|null;subject:string;priority:string;status:string;created_at:string;updated_at:string};
type CaseDetail = {case:CaseRow & {description:string};notes:{id:number;author_id:number;body:string;created_at:string}[]};
type Incident = {id:number;title:string;summary:string;severity:string;status:string;created_at:string;updated_at:string};
type Audit = {id:number;actor_id:number|null;action:string;target_type:string;target_id:string;summary:string;created_at:string};
type Staff = {user_id:number;display_name:string;role:string;granted_at:string};
type Overview = {generated_at:string;metrics:Record<string,number>;billing:{state:string;detail:string};ai:{state:string;detail:string}};
type ImportData = {summary:{receipts:number;missing_transactions:number;workspaces:number;last_import_at:string|null};recent:{user_id:number;receipts:number;latest:string}[];tracking_limit:string};
type Integration = {name:string;configured:boolean;record_count?:Record<string,number>|null;live_connection_verified:boolean;description:string};
type TrafficData = {generated_at:string;hours:{hour:string;requests:number;server_errors:number;client_errors:number}[];route_groups:{route_group:string;requests:number;avg_duration_ms:number;max_duration_ms:number}[];note:string};
type DevStatus = {generated_at:string;release:string;api:string;database:string;database_latency_ms:number;uptime_seconds:number;python_version:string;registered_api_routes:number;migration:string|null;packages:Record<string,string>;integrations:Integration[];runtime_note:string};

type LinkItem = {id:Screen;name:string;icon:typeof Activity};
const adminNav:LinkItem[] = [
  {id:"overview",name:"Overview",icon:BarChart3},
  {id:"users",name:"Users & access",icon:Users},
  {id:"support",name:"Support cases",icon:ClipboardList},
  {id:"imports",name:"Banking & imports",icon:Landmark},
  {id:"incidents",name:"Incidents",icon:AlertTriangle},
  {id:"audit",name:"Audit trail",icon:Fingerprint},
  {id:"staff",name:"Team permissions",icon:ShieldCheck},
  {id:"billing",name:"Billing & AI",icon:CreditCard},
];
const devNav:LinkItem[] = [
  {id:"health",name:"Infrastructure",icon:HeartPulse},
  {id:"traffic",name:"API request metrics",icon:Activity},
  {id:"errors",name:"Errors",icon:Bug},
  {id:"imports",name:"Import diagnostics",icon:FileUp},
  {id:"incidents",name:"Incident response",icon:AlertTriangle},
  {id:"audit",name:"Audit trail",icon:Fingerprint},
  {id:"billing",name:"Integrations",icon:Wrench},
];
const title:Record<Screen,string> = {overview:"Platform overview",users:"User operations",support:"Support workspace",imports:"Banking & imports",incidents:"Incident management",audit:"Security audit log",staff:"Team permissions",billing:"Integrations & billing",health:"Developer operations",traffic:"API traffic & errors",errors:"Backend errors"};
const fmt = (n:number) => new Intl.NumberFormat("en-US").format(n || 0);
const time = (v:string|null|undefined) => v ? new Date(v).toLocaleString() : "Not recorded";
const err = (e:unknown) => e instanceof Error ? e.message : String(e);
const endpoint = "/api/control/ops";

export function OperationsConsole({mode}:{mode:Mode}) {
  const [screen,setScreen] = useState<Screen>(mode==="admin"?"overview":"health");
  const [roles,setRoles] = useState<string[]>([]);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState("");
  const [success,setSuccess] = useState("");
  const [refresh,setRefresh] = useState(0);
  const [overview,setOverview] = useState<Overview|null>(null);
  const [dev,setDev] = useState<DevStatus|null>(null);
  const [traffic,setTraffic] = useState<TrafficData|null>(null);
  const [errors,setErrors] = useState<ErrorData|null>(null);
  const [resolveNote,setResolveNote] = useState("");
  const [imports,setImports] = useState<ImportData|null>(null);
  const [users,setUsers] = useState<Paginated<UserRow>|null>(null);
  const [search,setSearch] = useState("");
  const [query,setQuery] = useState("");
  const [userOffset,setUserOffset] = useState(0);
  const [selectedUser,setSelectedUser] = useState<UserDetail|null>(null);
  const [emailReason,setEmailReason] = useState("");
  const [revealedEmail,setRevealedEmail] = useState("");
  const [reason,setReason] = useState("");
  const [confirmation,setConfirmation] = useState("");
  const [cases,setCases] = useState<Paginated<CaseRow>|null>(null);
  const [selectedCase,setSelectedCase] = useState<CaseDetail|null>(null);
  const [caseSubject,setCaseSubject] = useState("");
  const [caseDescription,setCaseDescription] = useState("");
  const [caseUser,setCaseUser] = useState("");
  const [casePriority,setCasePriority] = useState("normal");
  const [caseNote,setCaseNote] = useState("");
  const [caseStatusReason,setCaseStatusReason] = useState("");
  const [caseStatus,setCaseStatus] = useState("in_progress");
  const [incidents,setIncidents] = useState<Incident[]>([]);
  const [incidentTitle,setIncidentTitle] = useState("");
  const [incidentSummary,setIncidentSummary] = useState("");
  const [incidentSeverity,setIncidentSeverity] = useState("sev3");
  const [incidentUpdates,setIncidentUpdates] = useState<Record<number,string>>({});
  const [audit,setAudit] = useState<Paginated<Audit>|null>(null);
  const [auditOffset,setAuditOffset] = useState(0);
  const [staff,setStaff] = useState<Staff[]>([]);
  const [staffUser,setStaffUser] = useState("");
  const [staffRole,setStaffRole] = useState("support");
  const [staffGrant,setStaffGrant] = useState("true");
  const [staffReason,setStaffReason] = useState("");
  const nav=(mode==="admin"?adminNav:devNav).filter(item=>item.id!=="staff"||roles.includes("owner"));
  const can = (...r:string[]) => roles.includes("owner") || r.some(v=>roles.includes(v));

  const load = useCallback(async () => {
    setLoading(true);setError("");
    try {
      const who = await request<{roles:string[];user_id:number}>(`${endpoint}/me`);
      setRoles(who.roles);
      const data = screen === "overview" ? await request<Overview>(`${endpoint}/overview`)
        : screen === "users" ? await request<Paginated<UserRow>>(`${endpoint}/users?q=${encodeURIComponent(query)}&offset=${userOffset}&limit=25`)
        : screen === "support" ? await request<Paginated<CaseRow>>(`${endpoint}/support`)
        : screen === "imports" ? await request<ImportData>(`${endpoint}/imports`)
        : screen === "incidents" ? await request<{items:Incident[]}>(`${endpoint}/incidents`)
        : screen === "audit" ? await request<Paginated<Audit>>(`${endpoint}/audit?offset=${auditOffset}&limit=40`)
        : screen === "staff" ? await request<{items:Staff[]}>(`${endpoint}/staff`)
        : screen === "traffic" ? await request<TrafficData>(`${endpoint}/developer/traffic`)
        : screen === "errors" ? await request<ErrorData>(`${endpoint}/developer/errors`)
        : screen === "health" || screen === "billing" ? await request<DevStatus>(`${endpoint}/developer/status`)
        : null;
      if(screen==="overview")setOverview(data as Overview);
      if(screen==="users")setUsers(data as Paginated<UserRow>);
      if(screen==="support")setCases(data as Paginated<CaseRow>);
      if(screen==="imports")setImports(data as ImportData);
      if(screen==="incidents")setIncidents((data as {items:Incident[]}).items);
      if(screen==="audit")setAudit(data as Paginated<Audit>);
      if(screen==="staff")setStaff((data as {items:Staff[]}).items);
      if(screen==="health"||screen==="billing")setDev(data as DevStatus);
      if(screen==="traffic")setTraffic(data as TrafficData);
      if(screen==="errors")setErrors(data as ErrorData);
    } catch(e) {setError(err(e));} finally {setLoading(false);}
  },[screen,refresh,query,userOffset,auditOffset]);
  useEffect(()=>{void load();},[load]);
  const change=(next:Screen)=>{setScreen(next);setError("");setSuccess("");setSelectedCase(null);setSelectedUser(null);};
  async function action<T>(fn:()=>Promise<T>,message:string){
    setLoading(true);setError("");setSuccess("");
    try {await fn();setSuccess(message);setRefresh(n=>n+1);}
    catch(e){setError(err(e));}
    finally{setLoading(false);}
  }
  async function openUser(id:number){
    try{setSelectedUser(await request<UserDetail>(`${endpoint}/users/${id}`));setReason("");setConfirmation("");setEmailReason("");setRevealedEmail("");setError("");}
    catch(e){setError(err(e));}
  }
  async function revealContactEmail() {
    if (!selectedUser || emailReason.trim().length < 10 || !can("admin")) return;
    try {
      const result = await request<{email:string}>(`${endpoint}/users/${selectedUser.id}/reveal-email`, {
        method: "POST", body: JSON.stringify({reason: emailReason.trim()}),
      });
      setRevealedEmail(result.email);
      setEmailReason("");
      setError("");
    } catch(e) { setError(err(e)); }
  }
  async function openCase(id:number){
    try{setSelectedCase(await request<CaseDetail>(`${endpoint}/support/${id}`));setError("");}
    catch(e){setError(err(e));}
  }
  const post=(path:string,body:unknown)=>request(`${endpoint}${path}`,{method:"POST",body:JSON.stringify(body)});

  return <main className={styles.root} data-ginfinity-operations={mode}>
    <div className={styles.layout}>
      <aside className={styles.sidebar}>
        <Link href="/staff" className={styles.logo}><span className={styles.logoMark}>G</span><span>StalkMoney<small>STAFF OPERATIONS · V2.24</small></span></Link>
        {/* GINFINITY_V224_OPS */}
        <div className={styles.sideLabel}>WORKSPACE</div>
        {nav.map(item=>{const Icon=item.icon;return <button type="button" key={item.id} className={`${styles.navItem} ${screen===item.id?styles.navSelected:""}`} onClick={()=>change(item.id)}><Icon size={17}/>{item.name}</button>;})}
        <div className={styles.sideBottom}>
          <span><LockKeyhole size={14}/> Server-side permissions</span>
          <span>Staff console · role-protected</span>
        </div>
      </aside>
      <section className={styles.content}>
        <header className={styles.topbar}>
          <div><p className={styles.eyebrow}>STALKMONEY / {mode.toUpperCase()} OPERATIONS</p><h1>{title[screen]}</h1><p className={styles.subheading}>Live operational data · actions are permission checked and audited</p></div>
          <div className={styles.headerRight}><span className={styles.roleLabel}><ShieldCheck size={14}/>{roles.length?roles.join(" / "):"Restricted"}</span><button type="button" className={styles.primaryButton} onClick={()=>setRefresh(n=>n+1)} disabled={loading}><RefreshCcw size={15}/> Refresh</button></div>
        </header>
        {error&&<div className={styles.error} role="alert"><XCircle size={18}/><span>{error}</span><button onClick={()=>setError("")} aria-label="Dismiss error">×</button></div>}
        {success&&<div className={styles.success} role="status"><CheckCircle2 size={18}/>{success}</div>}
        {loading&&<div className={styles.progress}>Updating operational data…</div>}

        {screen==="overview"&&overview&&<>
          <div className={styles.metricGrid}>{[
            ["Users",overview.metrics.users,Users],["Tracked accounts",overview.metrics.accounts,Landmark],
            ["Ledger transactions",overview.metrics.transactions,Activity],["Imported rows",overview.metrics.imports,FileUp],
            ["Suspended workspaces",overview.metrics.suspended,LockKeyhole],
            ["Open support cases",overview.metrics.open_cases,ClipboardList],
            ["Active incidents",overview.metrics.open_incidents,AlertTriangle],
            ["Internal transfers",overview.metrics.transfers,GitBranch],
          ].map(([label,n,Icon])=>{const P=Icon as typeof Activity;return <div className={styles.metric} key={label as string}><div><span>{label as string}</span><P size={18}/></div><strong>{fmt(n as number)}</strong></div>;})}</div>
          <div className={styles.twoColumns}>
            <section className={styles.panel}><h2>Operational priorities</h2><div className={styles.kv}><span>Support backlog</span><strong>{overview.metrics.open_cases} unresolved</strong></div><div className={styles.kv}><span>Incidents requiring attention</span><strong>{overview.metrics.open_incidents}</strong></div><div className={styles.kv}><span>Workspace restrictions</span><strong>{overview.metrics.suspended}</strong></div><p className={styles.note}>All counts come from PostgreSQL. This panel does not infer user activity from incomplete datasets.</p></section>
            <section className={styles.panel}><h2>Connected platform capabilities</h2><div className={styles.kv}><span>Clerk authentication</span><strong>Existing integration</strong></div><div className={styles.kv}><span>Plaid Sandbox</span><strong>Stored data available</strong></div><div className={styles.kv}><span>Billing provider</span><strong className={styles.muted}>Not integrated</strong></div><div className={styles.kv}><span>OpenAI API</span><strong className={styles.muted}>Not integrated</strong></div><p className={styles.note}>Open the Developer workspace to distinguish configuration from verified connectivity.</p></section>
          </div>
        </>}

        {screen==="users"&&<>
          <section className={styles.panel}><div className={styles.panelHeading}><h2>Workspace directory</h2><span>Only aggregate financial counts; no raw transactions</span></div>
            <form className={styles.inlineForm} onSubmit={e=>{e.preventDefault();setUserOffset(0);setQuery(search);}}><Search size={17}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search workspace name, email, or ID"/><button className={styles.primaryButton} type="submit">Search</button></form>
            <div className={styles.tableScroll}><table><thead><tr><th>Workspace</th><th>Identity</th><th>Accounts</th><th>Transactions</th><th>Access</th><th></th></tr></thead><tbody>{(users?.items||[]).map(u=><tr key={u.id}><td><strong>{u.display_name}</strong><small>#{u.id} · {u.masked_email}</small></td><td>{u.linked?"Clerk linked":"Local"}</td><td>{u.accounts}</td><td>{u.transactions}</td><td><span className={u.suspended?styles.bad:styles.good}>{u.suspended?"Suspended":"Active"}</span></td><td><button className={styles.linkButton} onClick={()=>void openUser(u.id)}>Manage</button></td></tr>)}</tbody></table></div>
            <div className={styles.pager}><span>{users?.total||0} workspaces</span><div><button disabled={!userOffset} onClick={()=>setUserOffset(n=>Math.max(0,n-25))}>Previous</button><button disabled={!users||userOffset+25>=users.total} onClick={()=>setUserOffset(n=>n+25)}>Next</button></div></div>
          </section>
          {selectedUser&&<section className={styles.panel}><div className={styles.panelHeading}><h2>{selectedUser.display_name || `Workspace #${selectedUser.id}`}</h2><button className={styles.linkButton} onClick={()=>setSelectedUser(null)}>Close</button></div>
            <p className={styles.muted}>{selectedUser.masked_email} · workspace #{selectedUser.id}</p>
            <div className={styles.actionBlock}>
              <h3>Registered contact email</h3>
              <p>{revealedEmail || selectedUser.masked_email}</p>
              {can("admin") && !revealedEmail && <div className={styles.inlineForm}>
                <input aria-label="Reason for viewing registered email" placeholder="Reason for access (10+ characters)"
                  minLength={10} maxLength={500} value={emailReason} onChange={e => setEmailReason(e.target.value)} />
                <button type="button" className={styles.primaryButton} disabled={emailReason.trim().length < 10}
                  onClick={()=>void revealContactEmail()}>Reveal full email (audited)</button>
              </div>}
              {!can("admin") && <p>Only an authorized admin or platform owner can reveal the registered email.</p>}
            </div>
            <div className={styles.compactGrid}>{Object.entries(selectedUser.stats).filter(([key])=>!key.endsWith("at")).map(([k,v])=><div key={k}><span>{k.replaceAll("_"," ")}</span><strong>{v===null?"—":String(v)}</strong></div>)}</div>
            {can("admin")&&<div className={styles.actionBlock}><h3>Workspace access restriction</h3><p>Suspension blocks this user's authenticated StalkMoney API access. It does not revoke their Clerk session or disconnect bank providers.</p>
              <div className={styles.inputRow}><label>Reason (required)<textarea rows={2} value={reason} onChange={e=>setReason(e.target.value)} placeholder="Describe why this administrative change is necessary"/></label><label>Confirm with {selectedUser.stats.suspended?"RESTORE":"SUSPEND"}<input value={confirmation} onChange={e=>setConfirmation(e.target.value)}/></label></div>
              <button disabled={loading||reason.trim().length<10||confirmation!==(selectedUser.stats.suspended?"RESTORE":"SUSPEND")} className={selectedUser.stats.suspended?styles.primaryButton:styles.dangerButton} onClick={()=>void action(async()=>{await post(`/users/${selectedUser.id}/${selectedUser.stats.suspended?"restore":"suspend"}`,{reason,confirmation});setSelectedUser(null);},"Workspace access updated; audit event recorded.")}>{selectedUser.stats.suspended?"Restore workspace":"Suspend StalkMoney access"}</button>
            </div>}
          </section>}
        </>}

        {screen==="support"&&<>
          <div className={styles.twoColumns}><section className={styles.panel}><h2>Create internal support case</h2><p className={styles.note}>This tracks an internal ticket. It does not email or notify a customer.</p>
            <form className={styles.stack} onSubmit={e=>{e.preventDefault();void action(async()=>{await post("/support",{subject:caseSubject,description:caseDescription,priority:casePriority,user_id:caseUser?Number(caseUser):null});setCaseSubject("");setCaseDescription("");},"Support case created.");}}>
              <label>Subject<input required minLength={5} maxLength={160} value={caseSubject} onChange={e=>setCaseSubject(e.target.value)}/></label>
              <label>Description<textarea required minLength={10} maxLength={2000} rows={3} value={caseDescription} onChange={e=>setCaseDescription(e.target.value)}/></label>
              <div className={styles.inputRow}><label>Workspace ID (optional)<input type="number" min="1" value={caseUser} onChange={e=>setCaseUser(e.target.value)}/></label><label>Priority<select value={casePriority} onChange={e=>setCasePriority(e.target.value)}>{["low","normal","high","urgent"].map(x=><option key={x}>{x}</option>)}</select></label></div>
              <button type="submit" className={styles.primaryButton} disabled={loading}><Plus size={16}/> Create case</button>
            </form>
          </section><section className={styles.panel}><h2>Ticket queue</h2><div className={styles.itemList}>{(cases?.items||[]).map(c=><button key={c.id} className={styles.item} onClick={()=>void openCase(c.id)}><strong>#{c.id} · {c.subject}</strong><span>{c.priority} priority · {c.status} · {time(c.updated_at)}</span></button>)}{!cases?.items?.length&&<p className={styles.empty}>No cases yet.</p>}</div></section></div>
          {selectedCase&&<section className={styles.panel}><div className={styles.panelHeading}><h2>Case #{selectedCase.case.id} — {selectedCase.case.subject}</h2><button className={styles.linkButton} onClick={()=>setSelectedCase(null)}>Close</button></div><p>{selectedCase.case.description}</p><p className={styles.note}>Workspace ID: {selectedCase.case.user_id??"Unassigned"} · Status: {selectedCase.case.status}</p>
            <h3>Internal notes</h3><div className={styles.notes}>{selectedCase.notes.map(n=><p key={n.id}><strong>Staff #{n.author_id}</strong> · {time(n.created_at)}<span>{n.body}</span></p>)}{selectedCase.notes.length===0&&<p className={styles.empty}>No notes yet.</p>}</div>
            <form className={styles.stack} onSubmit={e=>{e.preventDefault();void action(async()=>{await post(`/support/${selectedCase.case.id}/notes`,{body:caseNote});await openCase(selectedCase.case.id);},"Internal note saved.");setCaseNote("");}}><label>New internal note<textarea minLength={3} required maxLength={2000} rows={2} value={caseNote} onChange={e=>setCaseNote(e.target.value)}/></label><button className={styles.primaryButton}>Add note</button></form>
            <form className={styles.inlineForm} onSubmit={e=>{e.preventDefault();void action(async()=>{await post(`/support/${selectedCase.case.id}/status`,{status:caseStatus,reason:caseStatusReason});await openCase(selectedCase.case.id);setCaseStatusReason("");},"Case status updated.");}}><select value={caseStatus} onChange={e=>setCaseStatus(e.target.value)}>{["open","in_progress","waiting","resolved"].map(x=><option key={x}>{x}</option>)}</select><input placeholder="Reason for status change (min 5 characters)" required minLength={5} value={caseStatusReason} onChange={e=>setCaseStatusReason(e.target.value)}/><button className={styles.primaryButton}>Update status</button></form>
          </section>}
        </>}

        {screen==="imports"&&imports&&<>
          <div className={styles.metricGrid}>{[["Committed import receipts",imports.summary.receipts,FileUp],["Missing linked transactions",imports.summary.missing_transactions,AlertTriangle],["Importing workspaces",imports.summary.workspaces,Users]].map(([l,n,Icon])=>{const I=Icon as typeof FileUp;return <div className={styles.metric} key={l as string}><div><span>{l as string}</span><I size={18}/></div><strong>{fmt(n as number)}</strong></div>;})}</div>
          <section className={styles.panel}><h2>Statement-import reconciliation</h2><p className={styles.note}>Latest committed import: {time(imports.summary.last_import_at)}. {imports.tracking_limit}</p><div className={styles.tableScroll}><table><thead><tr><th>Workspace ID</th><th>Imported rows</th><th>Last import</th></tr></thead><tbody>{imports.recent.map(r=><tr key={r.user_id}><td>#{r.user_id}</td><td>{r.receipts}</td><td>{time(r.latest)}</td></tr>)}</tbody></table></div></section>
        </>}

        {screen==="incidents"&&<>
          {can("admin","developer")&&<section className={styles.panel}><h2>Declare an operational incident</h2><form className={styles.stack} onSubmit={e=>{e.preventDefault();void action(async()=>{await post("/incidents",{title:incidentTitle,summary:incidentSummary,severity:incidentSeverity});setIncidentTitle("");setIncidentSummary("");},"Incident created and audited.");}}><div className={styles.inputRow}><label>Title<input value={incidentTitle} required minLength={5} maxLength={180} onChange={e=>setIncidentTitle(e.target.value)}/></label><label>Severity<select value={incidentSeverity} onChange={e=>setIncidentSeverity(e.target.value)}>{["sev1","sev2","sev3","sev4"].map(x=><option key={x}>{x}</option>)}</select></label></div><label>Investigation summary<textarea required minLength={10} maxLength={2000} rows={2} value={incidentSummary} onChange={e=>setIncidentSummary(e.target.value)}/></label><button className={styles.primaryButton}>Declare incident</button></form></section>}
          <section className={styles.panel}><h2>Operational incidents</h2>{incidents.length===0?<p className={styles.empty}>No incidents recorded.</p>:incidents.map(i=><article key={i.id} className={styles.incident}><div className={styles.incidentHeader}><strong>#{i.id} · {i.title}</strong><span className={i.status==="resolved"?styles.good:styles.bad}>{i.severity} / {i.status}</span></div><p>{i.summary}</p><small>{time(i.updated_at)}</small>{can("admin","developer")&&<form className={styles.inlineForm} onSubmit={e=>{e.preventDefault();const status=(e.currentTarget.elements.namedItem("status") as HTMLSelectElement).value;void action(async()=>{await post(`/incidents/${i.id}/status`,{status,update:incidentUpdates[i.id]||""});setIncidentUpdates(prev=>({...prev,[i.id]:""}));},"Incident status recorded.");}}><select name="status" defaultValue={i.status}>{["investigating","identified","monitoring","resolved"].map(x=><option key={x}>{x}</option>)}</select><input placeholder="Status update reason" required minLength={5} value={incidentUpdates[i.id]||""} onChange={e=>setIncidentUpdates(prev=>({...prev,[i.id]:e.target.value}))}/><button className={styles.primaryButton}>Update</button></form>}</article>)}</section>
        </>}

        {screen==="audit"&&<section className={styles.panel}><h2>Append-only administrative audit trail</h2><p className={styles.note}>Includes operations performed through this console after V2.23 installation; it is not a complete historic application audit.</p><div className={styles.tableScroll}><table><thead><tr><th>When</th><th>Actor</th><th>Action</th><th>Target</th><th>Reason / summary</th></tr></thead><tbody>{(audit?.items||[]).map(a=><tr key={a.id}><td>{time(a.created_at)}</td><td>#{a.actor_id??"—"}</td><td>{a.action}</td><td>{a.target_type} #{a.target_id}</td><td>{a.summary}</td></tr>)}</tbody></table></div><div className={styles.pager}><span>{audit?.total||0} recorded events</span><div><button disabled={auditOffset===0} onClick={()=>setAuditOffset(n=>Math.max(0,n-40))}>Previous</button><button disabled={!audit||auditOffset+40>=audit.total} onClick={()=>setAuditOffset(n=>n+40)}>Next</button></div></div></section>}

        {screen==="staff"&&<>
          <section className={styles.panel}><h2>Owner-managed staff roles</h2><p className={styles.note}>Only users in the server-side GINFINITY_OWNER_CLERK_IDS allowlist can change roles. Owner rights cannot be granted here.</p>
            <div className={styles.tableScroll}><table><thead><tr><th>Workspace</th><th>Role</th><th>Assigned</th></tr></thead><tbody>{staff.map(s=><tr key={`${s.user_id}:${s.role}`}><td>#{s.user_id} {s.display_name}</td><td>{s.role}</td><td>{time(s.granted_at)}</td></tr>)}</tbody></table></div>
            <form className={styles.stack} onSubmit={e=>{e.preventDefault();void action(async()=>{await post(`/staff/${staffUser}/role`,{role:staffRole,enabled:staffGrant==="true",reason:staffReason});setStaffReason("");},"Staff role change saved and audited.");}}><div className={styles.inputRow}><label>Workspace ID<input type="number" min="1" required value={staffUser} onChange={e=>setStaffUser(e.target.value)}/></label><label>Role<select value={staffRole} onChange={e=>setStaffRole(e.target.value)}>{["admin","developer","support","analyst"].map(x=><option key={x}>{x}</option>)}</select></label><label>Change<select value={staffGrant} onChange={e=>setStaffGrant(e.target.value)}><option value="true">Grant</option><option value="false">Revoke</option></select></label></div><label>Reason<input required minLength={10} maxLength={500} value={staffReason} onChange={e=>setStaffReason(e.target.value)}/></label><button className={styles.primaryButton}>Apply role change</button></form>
          </section>
        </>}

        {screen==="traffic"&&traffic&&<>
          <div className={styles.metricGrid}>{[["Requests (24h)",traffic.hours.reduce((a,b)=>a+Number(b.requests||0),0),Activity],["Server errors",traffic.hours.reduce((a,b)=>a+Number(b.server_errors||0),0),AlertTriangle],["Client errors",traffic.hours.reduce((a,b)=>a+Number(b.client_errors||0),0),XCircle],["Route groups",traffic.route_groups.length,Code2]].map(([label,value,Icon])=>{const I=Icon as typeof Activity;return <div className={styles.metric} key={label as string}><div><span>{label as string}</span><I size={18}/></div><strong>{fmt(value as number)}</strong></div>;})}</div>
          <section className={styles.panel}><h2>HTTP request activity, last 24 hours</h2><p className={styles.note}>{traffic.note} API metrics are recorded in 1-minute aggregate buckets. They are not full distributed traces or exception stack traces.</p><div className={styles.tableScroll}><table><thead><tr><th>Hour</th><th>Requests</th><th>4xx responses</th><th>5xx responses</th></tr></thead><tbody>{traffic.hours.map(h=><tr key={h.hour}><td>{time(h.hour)}</td><td>{fmt(h.requests)}</td><td>{fmt(h.client_errors)}</td><td>{fmt(h.server_errors)}</td></tr>)}</tbody></table></div>{traffic.hours.length===0&&<p className={styles.empty}>No recorded traffic yet. Generate a few authenticated API requests and refresh.</p>}</section>
          <section className={styles.panel}><h2>Route family performance</h2><div className={styles.tableScroll}><table><thead><tr><th>Route group</th><th>Requests</th><th>Avg latency (ms)</th><th>Max latency (ms)</th></tr></thead><tbody>{traffic.route_groups.map(x=><tr key={x.route_group}><td>{x.route_group}</td><td>{fmt(x.requests)}</td><td>{x.avg_duration_ms}</td><td>{x.max_duration_ms}</td></tr>)}</tbody></table></div></section>
        </>}

        {screen==="errors"&&errors&&<>
          <div className={styles.metricGrid}>{[["Open error groups",errors.open,Bug],["Occurrences (open)",errors.items.reduce((a,b)=>a+Number(b.occurrences||0),0),AlertTriangle]].map(([label,value,Icon])=>{const I=Icon as typeof Activity;return <div className={styles.metric} key={label as string}><div><span>{label as string}</span><I size={18}/></div><strong>{fmt(value as number)}</strong></div>;})}</div>
          <section className={styles.panel}><h2>Unhandled API errors</h2><p className={styles.note}>{errors.note} Alerts: {errors.alerts?"sent to the configured webhook for new or returning errors.":"off (set GINFINITY_ALERT_WEBHOOK_URL to enable)."}</p>
            {errors.items.length===0?<p className={styles.empty}>No open errors.</p>:<>
              <div className={styles.inputRow}><label>Resolution note (required to mark resolved)<textarea rows={2} value={resolveNote} onChange={e=>setResolveNote(e.target.value)} placeholder="What fixed it, or why it can be ignored"/></label></div>
              <div className={styles.tableScroll}><table><thead><tr><th>Error</th><th>Where</th><th>Count</th><th>Last seen</th><th></th></tr></thead><tbody>{errors.items.map(g=><tr key={g.id}>
                <td><strong>{g.error_type}</strong><br/><span className={styles.muted}>{g.message}</span><details><summary>Stack</summary><pre className={styles.muted}>{g.stack}</pre></details></td>
                <td>{g.method} {g.route_group}</td><td>{fmt(g.occurrences)}</td><td>{time(g.last_seen)}<br/><span className={styles.muted}>First: {time(g.first_seen)}</span></td>
                <td><button type="button" className={styles.primaryButton} disabled={loading||resolveNote.trim().length<5} onClick={()=>void action(async()=>{await post(`/developer/errors/${g.id}/resolve`,{note:resolveNote});setResolveNote("");},"Error marked resolved and audited.")}>Mark resolved</button></td>
              </tr>)}</tbody></table></div></>}
          </section>
        </>}

        {(screen==="health"||screen==="billing")&&dev&&<>
          {screen==="health"&&<><div className={styles.metricGrid}>{[["FastAPI",dev.api,Code2],["PostgreSQL",dev.database,Database],["DB latency",`${dev.database_latency_ms} ms`,HeartPulse],["Registered API routes",dev.registered_api_routes,GitBranch]].map(([l,v,Icon])=>{const I=Icon as typeof Activity;return <div className={styles.metric} key={l as string}><div><span>{l as string}</span><I size={18}/></div><strong>{String(v)}</strong></div>;})}</div><div className={styles.twoColumns}><section className={styles.panel}><h2>Runtime & releases</h2><div className={styles.kv}><span>Release</span><strong>{dev.release}</strong></div><div className={styles.kv}><span>Python</span><strong>{dev.python_version}</strong></div><div className={styles.kv}><span>Process uptime</span><strong>{Math.floor(dev.uptime_seconds/60)} minutes</strong></div><div className={styles.kv}><span>Database migration</span><strong>{dev.migration||"Not reported"}</strong></div><p className={styles.note}>{dev.runtime_note}</p></section><section className={styles.panel}><h2>Backend dependencies</h2>{Object.entries(dev.packages).map(([k,v])=><div className={styles.kv} key={k}><span>{k}</span><strong>{v}</strong></div>)}</section></div></>}
          <section className={styles.panel}><h2>Provider integrations</h2><p className={styles.note}>Configured = credential presence only; stored records = database state. Neither proves a live provider connection.</p><div className={styles.integrationGrid}>{dev.integrations.map(i=><article className={styles.integration} key={i.name}><div className={styles.incidentHeader}><strong>{i.name}</strong><span className={i.configured?styles.good:styles.muted}>{i.configured?"Configuration detected":"Not configured"}</span></div><p>{i.description}</p>{i.record_count&&<div className={styles.kv}>{Object.entries(i.record_count).map(([k,v])=><span key={k}>{k}: {fmt(v)}</span>)}</div>}<small>Live connectivity: {i.live_connection_verified?"Verified":"Not tested"}</small></article>)}</div></section>
          {screen==="billing"&&<section className={styles.panel}><h2>Billing and AI are intentionally unavailable</h2><p className={styles.note}>No real subscription billing provider or OpenAI API is integrated. Revenue, invoices, refunds, model usage, and AI costs cannot be operated until those providers and webhooks are implemented. We don't display fabricated data or functional-looking fake buttons.</p></section>}
        </>}
        <footer className={styles.footer}><span>StalkMoney / internal operations · V2.24</span><span><Clock3 size={13}/> Last refresh {new Date().toLocaleTimeString()}</span></footer>
      </section>
    </div>
  </main>;
}
