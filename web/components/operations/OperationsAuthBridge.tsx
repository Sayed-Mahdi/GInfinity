"use client";

import { useAuth } from "@clerk/nextjs";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { setSessionTokenGetter } from "@/lib/api";

/**
 * Session bridge for INTERNAL routes only. V2.23.2 correctly removed the finance
 * sidebar from /admin and /developer, but the original finance shell was also
 * the component that registered Clerk's getToken() for web/lib/api.ts.
 *
 * Registration must finish BEFORE OperationsConsole mounts: its first effect
 * immediately calls request('/api/control/ops/me'). Rendering children only
 * after this effect succeeds avoids the "Clerk is still initializing" race.
 *
 * This does not grant staff privileges. FastAPI independently verifies the
 * signed JWT AND each server-side permission on every control operation.
 */
export function OperationsAuthBridge({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const [registered, setRegistered] = useState(false);

  useEffect(() => {
    if (!isLoaded || !isSignedIn) {
      setSessionTokenGetter(null);
      setRegistered(false);
      return;
    }

    const getter = () => getToken();
    setSessionTokenGetter(getter);
    setRegistered(true);

    return () => {
      setSessionTokenGetter(null);
    };
  }, [getToken, isLoaded, isSignedIn]);

  if (!isLoaded || (isSignedIn && !registered)) {
    return (
      <main style={screenStyle}>
        <section style={panelStyle} aria-live="polite">
          <p style={eyebrowStyle}>STALKMONEY / STAFF OPERATIONS</p>
          <h1 style={headingStyle}>Connecting securely</h1>
          <p>Verifying your sign-in before opening the internal console…</p>
        </section>
      </main>
    );
  }

  if (!isSignedIn) {
    return (
      <main style={screenStyle}>
        <section style={panelStyle}>
          <p style={eyebrowStyle}>STALKMONEY / STAFF OPERATIONS</p>
          <h1 style={headingStyle}>Sign-in required</h1>
          <p>Sign in to StalkMoney with your staff account to open the internal console.</p>
          <p><a href="/" style={linkStyle}>Return to StalkMoney sign-in</a></p>
        </section>
      </main>
    );
  }

  return <>{children}</>;
}

const screenStyle = {
  minHeight: "100vh", display: "grid", placeItems: "center", padding: "24px",
  background: "#090e18", color: "#eaf0fb", fontFamily: "inherit",
} as const;
const panelStyle = {
  width: "min(100%, 560px)", padding: "34px", borderRadius: "15px",
  background: "#141e31", border: "1px solid #304366", lineHeight: 1.65,
} as const;
const eyebrowStyle = {
  color: "#87a5db", fontSize: "11px", letterSpacing: ".14em", fontWeight: 700,
} as const;
const headingStyle = {
  fontFamily: "var(--font-display)", fontWeight: 500, fontSize: "31px", margin: "10px 0 16px",
} as const;
const linkStyle = { color: "#a8c2fc" } as const;
