"use client";
import { StaffPortal } from "./staff/StaffPortal";

import {
  Activity, ArrowLeft, ArrowLeftRight, BarChart3, BriefcaseBusiness, PanelLeftClose, PanelLeftOpen,
  CircleHelp, Coins, FileUp, Command, Home, Menu, Monitor, Smartphone, Moon, Settings, Sparkles, Sun, Target,
  Wallet, X, LogOut,
  Repeat2, LayoutGrid,
} from "lucide-react";
import Link from "next/link";
import { BrandPiece } from "./brand-logo";
import { api, request, setSessionTokenGetter, type SignedInUser } from "@/lib/api";

// Refresh linked banks once per app load. The backend only contacts the bank when a
// connection is more than 6 hours old, so frequent visits cost nothing.
let bankAutoSyncStarted = false;
function autoSyncBanks() {
  if (bankAutoSyncStarted) return;
  bankAutoSyncStarted = true;
  request("/api/plaid/auto-sync", { method: "POST" }).catch(() => { /* optional; the next app load retries */ });
}
import { applyAppearance, readAppearance } from "@/lib/appearance";
import { useAuth, UserButton } from "@clerk/nextjs";
import { usePathname, useRouter } from "next/navigation";
import { ReactNode, useEffect, useState } from "react";

const NAV = [
  { href: "/", text: "Overview", icon: Home },
  { href: "/accounts", text: "Accounts", icon: Wallet },
  { href: "/transactions", text: "Transactions", icon: ArrowLeftRight },
  { href: "/g-suite", text: "G Suite", icon: LayoutGrid },
  { href: "/analytics", text: "Analytics", icon: BarChart3 },
  { href: "/budgets", text: "Budgets", icon: Coins },
  { href: "/goals", text: "Goals", icon: Target },
  { href: "/investments", text: "Investments", icon: BriefcaseBusiness },
  { href: "/g-ai", text: "Financial Intelligence", icon: Sparkles },
];

const isSuiteNavActive = (href: string, pathname: string) =>
  pathname === href || (href === "/g-suite" && (pathname.startsWith("/g-suite/") || pathname === "/imports" || pathname === "/subscriptions"));

type Theme = "dark" | "light";
type FinanceView = "desktop" | "mobile" | "exact";

// GINFINITY_V227_DESKTOP_FIT: accessible, always-visible on phones.
// "Desktop" means the real finance interface fitted to a phone, not a 1280px screenshot.
function FinanceViewSwitch({ value, onChange, feature = false }: {
  value: FinanceView; onChange: (value: FinanceView) => void; feature?: boolean;
}) {
  return <div className={`gi-v227-switch ${feature ? "gi-v227-switch--feature" : ""}`}
    role="group" aria-label="Phone layout">
    <button type="button" aria-pressed={value === "desktop"} title="Desktop-style layout"
      onClick={() => onChange("desktop")}>
      <Monitor size={13} aria-hidden="true"/> Fit
    </button>
    <button type="button" aria-pressed={value === "mobile"} title="Original mobile layout"
      onClick={() => onChange("mobile")}>
      <Smartphone size={13} aria-hidden="true"/> Mobile
    </button>
    <button type="button" aria-pressed={value === "exact"} title="Desktop-style layout, adapted to phone width"
      onClick={() => onChange("exact")}>
      <LayoutGrid size={13} aria-hidden="true"/> Desktop
    </button>
  </div>;
}

function FinanceAppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { isLoaded, isSignedIn, getToken, signOut } = useAuth();
  const [theme, setTheme] = useState<Theme>("light");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [financeView, setFinanceView] = useState<FinanceView>("desktop");
  const [collapsed, setCollapsed] = useState(false);
  const [ready, setReady] = useState(false);
  const [sessionUser, setSessionUser] = useState<SignedInUser | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [sessionError, setSessionError] = useState("");
  const isAuthPage = pathname.startsWith("/login") || pathname.startsWith("/signup");
  const isFinancialIntelligence = pathname === "/g-ai";
  const isOverview = pathname === "/";
  // Every G Suite tool shares the same return navigation (including /imports and /subscriptions).
  const isGSuiteTool = pathname.startsWith("/g-suite/") || pathname === "/imports" || pathname === "/subscriptions";

  useEffect(() => {
    const saved = window.localStorage.getItem("ginfinity-theme");
    const next: Theme = saved === "dark" ? "dark" : "light"; // light is the default
    setTheme(next);
    document.documentElement.dataset.theme = next;
    applyAppearance(readAppearance());
    setCollapsed(window.localStorage.getItem("ginfinity-sidebar-collapsed") === "true");
    const savedFinanceView = window.localStorage.getItem("ginfinity-view-mode-v227");
    setFinanceView(savedFinanceView === "mobile" || savedFinanceView === "exact" ? savedFinanceView : "desktop");
    setReady(true);
  }, []);

  useEffect(() => { setMobileOpen(false); }, [pathname]);

  // GINFINITY_V229_UNIFIED_PHONE_LAYOUT: accessible drawer for every Finance page.
  useEffect(() => {
    if (!mobileOpen) return;
    const prior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prior;
      window.removeEventListener("keydown", onKey);
    };
  }, [mobileOpen]);

  useEffect(() => {
    // Register Clerk's short-lived JWT retrieval before the API request effect.
    if (!isLoaded || !isSignedIn) {
      setSessionTokenGetter(null);
      return;
    }
    setSessionTokenGetter(() => getToken());
    return () => setSessionTokenGetter(null);
  }, [isLoaded, isSignedIn, getToken]);

  useEffect(() => {
    let active = true;
    if (isAuthPage) { setCheckingSession(false); return; }
    if (!isLoaded) return;
    if (!isSignedIn) {
      setSessionUser(null);
      setCheckingSession(false);
      router.replace("/login");
      return;
    }
    setSessionError("");
    setCheckingSession(true);
    api.me()
      .then(user => { if (active) { setSessionUser(user); autoSyncBanks(); } })
      .catch(error => { if (active) { setSessionUser(null); setSessionError((error as Error).message); } })
      .finally(() => { if (active) setCheckingSession(false); });
    return () => { active = false; };
  }, [pathname, router, isAuthPage, isLoaded, isSignedIn, getToken]);

  async function logout() {
    setSessionTokenGetter(null);
    setSessionUser(null);
    await signOut({ redirectUrl: "/login" });
    // Clear cached financial data in the document after sign-out.
    window.location.assign("/login");
  }


  function toggleSidebar() {
    const next = !collapsed;
    setCollapsed(next);
    window.localStorage.setItem("ginfinity-sidebar-collapsed", String(next));
  }

  function changeFinanceView(next: FinanceView) {
    setFinanceView(next);
    setMobileOpen(false);
    window.localStorage.setItem("ginfinity-view-mode-v227", next);
  }

  function changeTheme() {
    const next: Theme = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.dataset.theme = next;
    window.localStorage.setItem("ginfinity-theme", next);
  }


  if (isAuthPage) {
    return <div className="auth-screen"><div className="auth-frame">
      <div className="auth-top-actions"><button type="button" className="theme-toggle" onClick={changeTheme} aria-label="Toggle light/dark mode">{theme === "dark" ? <Sun size={19}/> : <Moon size={19}/>}</button></div>
      <Link href="/login" className="auth-brand" aria-label="StalkMoney"><BrandPiece piece="logo" height={46} /></Link>
      {children}
    </div></div>;
  }
  if (sessionError) {
    return <div className="auth-screen"><div className="auth-frame"><div className="auth-card">
      <h1>Could not open your financial workspace.</h1>
      <p className="auth-error" role="alert">{sessionError}</p>
      <p className="auth-disclaimer">Your existing records have not been changed. If you used this email for a local v0.4 account, link it explicitly instead of creating a duplicate workspace.</p>
      <button className="primary-button" onClick={logout}>Sign out</button>
    </div></div></div>;
  }
  if (!isLoaded || checkingSession || !sessionUser) {
    return <div className="session-loading" role="status">Checking your secure session…</div>;
  }

  return (
    <div className={`app-shell ${collapsed && !mobileOpen ? "is-collapsed" : ""} ${isFinancialIntelligence ? "is-financial-intelligence" : ""} ${isOverview ? "gi-overview-page" : "gi-feature-page"} ${financeView === "mobile" ? "gi-v227-mobile" : financeView === "exact" ? "gi-v227-desktop gi-v229-desktop" : "gi-v227-desktop"}`}>
      {mobileOpen && <button className="scrim" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
      <aside className={`sidebar ${mobileOpen ? "mobile-open" : ""}`} aria-label="Main navigation">
        <div className="brand-row">
          <Link href="/" className="brand" onClick={() => setMobileOpen(false)} aria-label="StalkMoney Home">
            <span className="brand-symbol"><BrandPiece piece="icon" height={30} /></span><span className="brand-name"><BrandPiece piece="wordmark" height={21} /></span>
          </Link>
          <button
            type="button"
            className="icon-button sidebar-head-toggle"
            onClick={toggleSidebar}
            aria-label={collapsed ? "Expand sidebar" : "Minimize sidebar"}
            title={collapsed ? "Expand sidebar" : "Minimize sidebar"}
            aria-expanded={!collapsed}
            aria-controls="ginfinity-main-navigation"
          >
            {collapsed ? <PanelLeftOpen size={19} strokeWidth={1.8}/> : <PanelLeftClose size={19} strokeWidth={1.8}/>}
          </button>
          <button className="icon-button sidebar-close" aria-label="Close menu" onClick={() => setMobileOpen(false)}><X size={19}/></button>
        </div>

        <nav className="nav-links" id="ginfinity-main-navigation">
          {NAV.map(({ href, text, icon: Icon }) => (
            <div key={href}>
              <Link href={href} onClick={() => setMobileOpen(false)} aria-label={text} className={`nav-link ${isSuiteNavActive(href, pathname) ? "active" : ""}`} title={collapsed || financeView === "desktop" ? text : undefined} aria-current={pathname === href ? "page" : undefined}>
                <Icon size={19} strokeWidth={1.8}/><span>{text}</span>
                {pathname === href && <span className="nav-active-dot" />}
              </Link>
            </div>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="nav-user"><strong>{sessionUser.display_name}</strong><span>{sessionUser.email}</span></div>
          <Link onClick={() => setMobileOpen(false)} aria-label="Settings" className={`nav-link ${pathname === "/settings" ? "active" : ""}`} href="/settings"><Settings size={19}/><span>Settings</span></Link>
          <button className="nav-link nav-logout" aria-label="Sign out" onClick={logout}><LogOut size={19}/><span>Sign out</span></button>
          <div className="sidebar-info"><span className="status-dot"/> Clerk development <span>· V2 workspace</span></div>
        </div>
      </aside>
      <div className="content-shell">
        {isOverview ? (
          <header className="topbar gi-overview-topbar">
            <div className="top-left">
              <button type="button" className="icon-button mobile-menu" aria-label="Open sidebar" aria-controls="ginfinity-main-navigation" aria-expanded={mobileOpen} onClick={() => setMobileOpen(true)}><Menu size={21}/></button>
            </div>
            <div className="top-actions">
              <FinanceViewSwitch value={financeView} onChange={changeFinanceView} />
              <button type="button" className="theme-toggle" onClick={changeTheme} aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`} title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`} aria-pressed={ready ? theme === "light" : undefined}>
                {theme === "dark" ? <Sun size={19}/> : <Moon size={19}/>}
              </button>
              <div className="gi-profile-control" aria-label="Your account menu">
                <UserButton userProfileMode="modal">
                  <UserButton.MenuItems>
                    <UserButton.Link href="/settings" label="StalkMoney settings" labelIcon={<Settings size={16}/>} />
                  </UserButton.MenuItems>
                </UserButton>
              </div>
            </div>
          </header>
        ) : (
          // A 48px navigation-only rail on mobile; no wasted desktop toolbar.
          // Settings and account management remain available from the sidebar.
          <header className="topbar gi-feature-mobile-topbar">
            <button type="button" className="icon-button mobile-menu" aria-label="Open sidebar" aria-controls="ginfinity-main-navigation" aria-expanded={mobileOpen} onClick={() => setMobileOpen(true)}><Menu size={21}/></button>
            <FinanceViewSwitch value={financeView} onChange={changeFinanceView} feature />
          </header>
        )}
        <main className="main-content" id="main-content">
          {isGSuiteTool && (
            <nav className="gi-suite-return" aria-label="G Suite navigation">
              <Link href="/g-suite" className="gi-suite-return-link">
                <ArrowLeft size={15} strokeWidth={1.8} aria-hidden="true" />
                <span>Back to G Suite</span>
              </Link>
            </nav>
          )}
          {children}
        </main>
        <footer className="app-footer"><span>StalkMoney by GWealthWise</span><span>Local development only · USD prototype · Signed-in workspace</span></footer>
      </div>
    </div>
  );
}

// GINFINITY_V2232_ROUTE_AWARE_SHELL: Operations screens render WITHOUT the finance sidebar.
// Finance keeps its existing component, state and navigation unchanged.
export function AppShell(props: Parameters<typeof FinanceAppShell>[0]) {
  const pathname = usePathname() || "";
  const internal = pathname === "/admin" || pathname.startsWith("/admin/") ||
    pathname === "/developer" || pathname.startsWith("/developer/") ||
    pathname === "/staff" || pathname.startsWith("/staff/");
  // GINFINITY_V224_STAFF_PORTAL: staff pages are isolated from Finance and verified by FastAPI.
  if (internal) return <StaffPortal>{props.children}</StaffPortal>;
  return <FinanceAppShell {...props} />;
}
