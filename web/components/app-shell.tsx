"use client";

import {
  Activity, ArrowLeftRight, BarChart3, BriefcaseBusiness, ChevronLeft, ChevronRight,
  CircleHelp, Coins, FileUp, Command, Home, Menu, Moon, Search, Settings, Sparkles, Sun, Target,
  Wallet, X, LogOut,
  Repeat2, LayoutGrid,
} from "lucide-react";
import Link from "next/link";
import { api, setSessionTokenGetter, type SignedInUser } from "@/lib/api";
import { useAuth, UserButton } from "@clerk/nextjs";
import { usePathname, useRouter } from "next/navigation";
import { FormEvent, ReactNode, useEffect, useState } from "react";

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

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { isLoaded, isSignedIn, getToken, signOut } = useAuth();
  const [theme, setTheme] = useState<Theme>("dark");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [search, setSearch] = useState("");
  const [ready, setReady] = useState(false);
  const [sessionUser, setSessionUser] = useState<SignedInUser | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [sessionError, setSessionError] = useState("");
  const isAuthPage = pathname.startsWith("/login") || pathname.startsWith("/signup");
  const isFinancialIntelligence = pathname === "/g-ai";

  useEffect(() => {
    const saved = window.localStorage.getItem("ginfinity-theme");
    const next: Theme = saved === "light" ? "light" : "dark";
    setTheme(next);
    document.documentElement.dataset.theme = next;
    setReady(true);
  }, []);

  useEffect(() => { setMobileOpen(false); }, [pathname]);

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
      .then(user => { if (active) setSessionUser(user); })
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


  function changeTheme() {
    const next: Theme = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.dataset.theme = next;
    window.localStorage.setItem("ginfinity-theme", next);
  }

  function searchSubmit(event: FormEvent) {
    event.preventDefault();
    if (search.trim()) router.push(`/transactions?q=${encodeURIComponent(search.trim())}`);
  }

  if (isAuthPage) {
    return <div className="auth-screen"><div className="auth-frame">
      <div className="auth-top-actions"><button type="button" className="theme-toggle" onClick={changeTheme} aria-label="Toggle light/dark mode">{theme === "dark" ? <Sun size={19}/> : <Moon size={19}/>}</button></div>
      <Link href="/login" className="auth-brand"><span className="auth-brand-symbol">∞</span> GInfinity</Link>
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
    <div className={`app-shell ${collapsed ? "is-collapsed" : ""} ${isFinancialIntelligence ? "is-financial-intelligence" : ""}`}>
      {mobileOpen && <button className="scrim" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
      <aside className={`sidebar ${mobileOpen ? "mobile-open" : ""}`} aria-label="Main navigation">
        <div className="brand-row">
          <Link href="/" className="brand" onClick={() => setMobileOpen(false)} aria-label="GInfinity Home">
            <span className="brand-symbol">∞</span><span className="brand-name">GInfinity</span>
          </Link>
          <button className="icon-button sidebar-close" aria-label="Close menu" onClick={() => setMobileOpen(false)}><X size={19}/></button>
        </div>

        <nav className="nav-links">
          {NAV.map(({ href, text, icon: Icon }) => (
            <div key={href}>
              <Link href={href} className={`nav-link ${isSuiteNavActive(href, pathname) ? "active" : ""}`} title={collapsed ? text : undefined} aria-current={pathname === href ? "page" : undefined}>
                <Icon size={19} strokeWidth={1.8}/><span>{text}</span>
                {pathname === href && <span className="nav-active-dot" />}
              </Link>
            </div>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="nav-user"><strong>{sessionUser.display_name}</strong><span>{sessionUser.email}</span></div>
          <Link className={`nav-link ${pathname === "/settings" ? "active" : ""}`} href="/settings"><Settings size={19}/><span>Settings</span></Link>
          <button className="nav-link nav-logout" onClick={logout}><LogOut size={19}/><span>Sign out</span></button>
          <button className="nav-link sidebar-collapse" onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}>
            {collapsed ? <ChevronRight size={19}/> : <ChevronLeft size={19}/>}<span>{collapsed ? "Expand" : "Collapse"}</span>
          </button>
          <div className="sidebar-info"><span className="status-dot"/> Clerk development <span>· Silver UI</span></div>
        </div>
      </aside>
      <div className="content-shell">
        <header className="topbar">
          <div className="top-left">
            <button className="icon-button mobile-menu" aria-label="Open navigation" onClick={() => setMobileOpen(true)}><Menu size={21}/></button>
            {pathname !== "/accounts" && <span className="breadcrumb">{NAV.find(n => n.href === pathname)?.text || (pathname === "/imports" ? "Import Statement" : pathname === "/subscriptions" ? "Subscriptions" : pathname === "/settings" ? "Settings" : pathname === "/g-suite/split" ? "G Split" : "Workspace")}</span>}
          </div>
          <div className="top-actions">
            {!isFinancialIntelligence && (
              <form className="global-search" onSubmit={searchSubmit} role="search">
                <Search size={17} aria-hidden="true"/><input value={search} onChange={e => setSearch(e.target.value)} aria-label="Search transactions" placeholder="Search transactions..." />
                <kbd>↵</kbd>
              </form>
            )}
            <button className="theme-toggle" onClick={changeTheme} aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`} title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`} aria-pressed={ready ? theme === "light" : undefined}>
              {theme === "dark" ? <Sun size={19}/> : <Moon size={19}/>}
            </button>
            <div className="gi-profile-control" aria-label="Your account menu">
              <UserButton userProfileMode="modal">
                <UserButton.MenuItems>
                  <UserButton.Link href="/settings" label="GInfinity settings" labelIcon={<Settings size={16} />} />
                </UserButton.MenuItems>
              </UserButton>
            </div>
          </div>
        </header>
        <main className="main-content" id="main-content">{children}</main>
        <footer className="app-footer"><span>GInfinity by GWealthWise</span><span>Local development only · USD prototype · Signed-in workspace</span></footer>
      </div>
    </div>
  );
}
