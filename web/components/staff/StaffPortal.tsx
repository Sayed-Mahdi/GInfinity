"use client";

import { SignIn, useAuth } from "@clerk/nextjs";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { ArrowUpRight, Code2, LayoutDashboard, LogOut, ShieldCheck } from "lucide-react";
import { setSessionTokenGetter } from "@/lib/api";
import styles from "./StaffPortal.module.css";

type StaffIdentity = { roles: string[]; user_id: number; release?: string };
type GateState = "checking" | "ready" | "denied" | "error";
const ENDPOINT = "/api/control/ops/me";

function Status({ title, children, retry, signOutAction }: { title: string; children: ReactNode; retry?: () => void; signOutAction?: () => void }) {
  return <main className={styles.entry}>
    <section className={styles.entryCard}>
      <div className={styles.brand}><span className={styles.brandIcon}>G</span><span>StalkMoney <small>Staff Operations</small></span></div>
      <div className={styles.lock}><ShieldCheck size={23} aria-hidden="true" /></div>
      <h1>{title}</h1><p>{children}</p>
      {retry && <button className={styles.mainAction} onClick={retry}>Try again</button>}
      {signOutAction && <button className={styles.mainAction} onClick={signOutAction}>Sign out to switch staff account</button>}
      <Link className={styles.plainLink} href="/">Customer Finance</Link>
    </section>
  </main>;
}

/**
 * A separate staff EXPERIENCE on the same existing Clerk instance.
 * Staff identity and permissions are enforced by FastAPI, not by this UI.
 * Customer finance routes never render staff controls or navigation.
 */
export function StaffPortal({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn, getToken, signOut } = useAuth();
  const pathname = usePathname() || "";
  const router = useRouter();
  const onSignInRoute = pathname === "/staff/sign-in";
  const onDeveloper = pathname.startsWith("/staff/developer");
  const [gate, setGate] = useState<GateState>("checking");
  const [staff, setStaff] = useState<StaffIdentity | null>(null);
  const [problem, setProblem] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setSessionTokenGetter(null);
    setStaff(null);
    setGate("checking");
    setProblem("");
    if (!isLoaded || !isSignedIn) return;

    // Register the existing authenticated API's token provider before mounting
    // any staff component. This prevents the V2.23.2 regression.
    setSessionTokenGetter(() => getToken());
    const verify = async () => {
      try {
        const token = await getToken();
        if (!token) throw new Error("Your Clerk session is not available. Sign in again.");
        const response = await fetch(ENDPOINT, {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store", credentials: "same-origin",
        });
        if (cancelled) return;
        if (response.status === 401 || response.status === 403) {
          setGate("denied"); return;
        }
        if (!response.ok) throw new Error(`Staff verification failed (${response.status})`);
        const result = await response.json() as StaffIdentity;
        const allowed = ["owner", "admin", "developer", "support", "analyst"];
        if (!Array.isArray(result.roles) || !result.roles.some(role => allowed.includes(role))) {
          setGate("denied"); return;
        }
        setStaff(result);
        setGate("ready");
      } catch (error) {
        if (!cancelled) {
          setProblem(error instanceof Error ? error.message : "Unable to validate staff access.");
          setGate("error");
        }
      }
    };
    void verify();
    return () => {
      cancelled = true;
      setSessionTokenGetter(null);
    };
  }, [getToken, isLoaded, isSignedIn, attempt]);

  if (!isLoaded) return <Status title="Connecting securely">Checking your sign-in status…</Status>;
  if (!isSignedIn) {
    if (!onSignInRoute) {
      return <Status title="Staff sign-in required">
        <Link href="/staff/sign-in" className={styles.mainAction}>Continue to staff sign-in</Link>
      </Status>;
    }
    return <main className={styles.entry}>
      <section className={styles.signInLayout}>
        <div className={styles.intro}>
          <div className={styles.brand}><span className={styles.brandIcon}>G</span><span>StalkMoney <small>Staff Operations</small></span></div>
          <p className={styles.eyebrow}>INTERNAL ACCESS</p>
          <h1>Operate StalkMoney with confidence.</h1>
          <p>Authorized staff only. Use your existing Clerk identity. Staff permissions are verified by the server after sign-in.</p>
          <p className={styles.disclaimer}>This is a separate staff portal, not a separate Clerk tenant or independent login session. Configure staff MFA in Clerk before production.</p>
          <Link href="/" className={styles.plainLink}>Return to customer Finance</Link>
        </div>
        <div className={styles.signInPanel}>
          <SignIn routing="hash" forceRedirectUrl="/staff" signUpUrl="/" />
        </div>
      </section>
    </main>;
  }

  if (gate === "checking") return <Status title="Verifying staff permissions">Checking your role with the StalkMoney backend…</Status>;
  if (gate === "error") return <Status title="Staff verification unavailable" retry={() => setAttempt(v => v + 1)}>{problem}</Status>;
  if (gate === "denied") return <Status title="Access restricted" signOutAction={() => void exit()}>This signed-in identity does not have an authorized StalkMoney staff role. Ask a platform owner to grant access or sign out and choose your staff account.</Status>;
  if (onSignInRoute) {
    return <Status title="You're signed in"><Link href="/staff" className={styles.mainAction}>Open staff console</Link></Status>;
  }
  if (onDeveloper && !staff?.roles.some(role => ["owner", "developer"].includes(role))) {
    return <Status title="Developer permission required" signOutAction={() => void exit()}>Your staff identity is valid but does not have engineering access.</Status>;
  }
  if (!onDeveloper && !staff?.roles.some(role => ["owner", "admin", "support", "analyst"].includes(role))) {
    return <Status title="Admin permission required" signOutAction={() => void exit()}>Your staff identity is valid but does not have access to administrative operations. Engineering is available through its dedicated route.</Status>;
  }

  async function exit() {
    setSigningOut(true);
    setSessionTokenGetter(null);
    try {
      await signOut();
      router.replace("/staff/sign-in");
    } catch {
      setSigningOut(false);
      setProblem("Sign-out could not complete. Please try again.");
    }
  }

  return <div className={styles.staffRoot}>
    <header className={styles.staffHeader}>
      <div className={styles.staffBrand}><ShieldCheck size={18}/><strong>StalkMoney</strong><span>Staff Console</span></div>
      <nav aria-label="Internal workspace" className={styles.topNav}>
        <Link href="/staff" aria-current={!onDeveloper ? "page" : undefined}><LayoutDashboard size={15}/> Operations</Link>
        {staff?.roles.some(role => ["owner", "developer"].includes(role)) &&
          <Link href="/staff/developer" aria-current={onDeveloper ? "page" : undefined}><Code2 size={15}/> Engineering</Link>}
      </nav>
      <div className={styles.controls}>
        <span className={styles.roles}>{staff?.roles.join(" · ")}</span>
        <a href="/" target="_blank" rel="noopener noreferrer" title="Open the customer application without leaving staff operations">Customer app <ArrowUpRight size={14}/></a>
        <button onClick={() => void exit()} disabled={signingOut}><LogOut size={15}/> {signingOut ? "Signing out…" : "Sign out"}</button>
      </div>
    </header>
    {problem && <div role="alert" className={styles.warning}>{problem}</div>}
    {children}
  </div>;
}
