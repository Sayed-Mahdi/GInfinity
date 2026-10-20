"use client";

import {
  Activity, ArrowLeftRight, BarChart3, BriefcaseBusiness, ChevronLeft, ChevronRight,
  CircleHelp, Coins, Command, Home, Menu, Moon, Search, Settings, Sparkles, Sun, Target,
  Wallet, X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { FormEvent, ReactNode, useEffect, useState } from "react";

const NAV = [
  { href: "/", text: "Overview", icon: Home },
  { href: "/accounts", text: "Accounts", icon: Wallet },
  { href: "/transactions", text: "Transactions", icon: ArrowLeftRight },
  { href: "/analytics", text: "Analytics", icon: BarChart3 },
  { href: "/budgets", text: "Budgets", icon: Coins },
  { href: "/goals", text: "Goals", icon: Target },
  { href: "/investments", text: "Investments", icon: BriefcaseBusiness },
  { href: "/g-ai", text: "G AI", icon: Sparkles },
];

type Theme = "dark" | "light";

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [theme, setTheme] = useState<Theme>("dark");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [search, setSearch] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const saved = window.localStorage.getItem("ginfinity-theme");
    const next: Theme = saved === "light" ? "light" : "dark";
    setTheme(next);
    document.documentElement.dataset.theme = next;
    setReady(true);
  }, []);

  useEffect(() => { setMobileOpen(false); }, [pathname]);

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

  return (
    <div className={`app-shell ${collapsed ? "is-collapsed" : ""}`}>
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
            <Link key={href} href={href} className={`nav-link ${pathname === href ? "active" : ""}`} title={collapsed ? text : undefined} aria-current={pathname === href ? "page" : undefined}>
              <Icon size={19} strokeWidth={1.8}/><span>{text}</span>
              {pathname === href && <span className="nav-active-dot" />}
            </Link>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <Link className={`nav-link ${pathname === "/settings" ? "active" : ""}`} href="/settings"><Settings size={19}/><span>Settings</span></Link>
          <button className="nav-link sidebar-collapse" onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}>
            {collapsed ? <ChevronRight size={19}/> : <ChevronLeft size={19}/>}<span>{collapsed ? "Expand" : "Collapse"}</span>
          </button>
          <div className="sidebar-info"><span className="status-dot"/> Local prototype <span>· Silver UI</span></div>
        </div>
      </aside>
      <div className="content-shell">
        <header className="topbar">
          <div className="top-left">
            <button className="icon-button mobile-menu" aria-label="Open navigation" onClick={() => setMobileOpen(true)}><Menu size={21}/></button>
            <span className="breadcrumb">{NAV.find(n => n.href === pathname)?.text || (pathname === "/settings" ? "Settings" : "Workspace")}</span>
          </div>
          <div className="top-actions">
            <form className="global-search" onSubmit={searchSubmit} role="search">
              <Search size={17} aria-hidden="true"/><input value={search} onChange={e => setSearch(e.target.value)} aria-label="Search transactions" placeholder="Search transactions..." />
              <kbd>↵</kbd>
            </form>
            <button className="theme-toggle" onClick={changeTheme} aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`} title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`} aria-pressed={ready ? theme === "light" : undefined}>
              {theme === "dark" ? <Sun size={19}/> : <Moon size={19}/>}
            </button>
            <div className="avatar" title="Local development user">G</div>
          </div>
        </header>
        <main className="main-content" id="main-content">{children}</main>
        <footer className="app-footer"><span>GInfinity by GWealthWise</span><span>Local development only · USD prototype · No authentication</span></footer>
      </div>
    </div>
  );
}
