"use client";

import React, { useState, useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import {
  LayoutDashboard,
  Map,
  Network,
  Banknote,
  Sun,
  Moon,
  LogOut,
  Menu,
  X,
  ChevronDown,
  ShieldCheck,
  FileText,
  AlertTriangle,
  Workflow,
} from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { useTheme } from "../contexts/ThemeContext";
import FloatingChatbot from "./FloatingChatbot";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/map", label: "Heatmap", icon: Map },
  { href: "/graph", label: "Network", icon: Network },
  { href: "/orchestrator", label: "Orchestrator", icon: Workflow },
  { href: "/currency", label: "Currency", icon: Banknote },
  { href: "/complaint", label: "Complaints", icon: FileText },
  { href: "/report-scam", label: "Report", icon: AlertTriangle },
];

const s = (vars: Record<string, string>) => vars as React.CSSProperties;

export default function ClientLayout({ children }: { children: React.ReactNode }) {
  const { user, loading: authLoading, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const pathname = usePathname();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  useEffect(() => {
    if (!authLoading && !user && pathname !== "/login" && pathname !== "/register") {
      router.push("/login");
    }
  }, [authLoading, user, pathname, router]);

  useEffect(() => { setMobileMenuOpen(false); }, [pathname]);

  if (authLoading) {
    return (
      <div className="flex items-center justify-center h-screen" style={{ background: "var(--bg)" }}>
        <div className="text-center">
          <div className="w-10 h-10 border-[3px] border-[var(--brand)] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="mt-3 text-[0.75rem] font-medium" style={{ color: "var(--text-muted)" }}>Loading Rakshak...</p>
        </div>
      </div>
    );
  }

  if (!user || pathname === "/login" || pathname === "/register") {
    return <>{children}</>;
  }

  const initials = user.full_name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  const navItemStyle = (active: boolean): React.CSSProperties => active
    ? { color: "var(--brand)", background: "var(--brand-soft)" }
    : { color: "var(--text-muted)" };

  const navItemHoverClass = "hover:bg-[var(--surface-2)]";

  return (
    <div className="min-h-screen flex flex-col" style={{ background: "var(--bg)", color: "var(--text-primary)" }}>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:z-[9999] focus:top-4 focus:left-4 focus:px-4 focus:py-2 focus:rounded-lg focus:outline-none"
        style={{ background: "var(--brand)", color: "#fff" }}
      >
        Skip to main content
      </a>

      {/* ── Header ── */}
      <header className="sticky top-0 z-50 backdrop-blur-xl border-b" style={{ background: "var(--surface-1)", borderColor: "var(--border)" }}>
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6">
          <div className="flex items-center justify-between h-12">

            {/* Logo */}
            <Link href="/" className="flex items-center gap-2 shrink-0">
              <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: "var(--brand)" }}>
                <ShieldCheck className="w-4 h-4 text-white" strokeWidth={1.5} />
              </div>
              <span className="text-sm font-bold hidden sm:block" style={{ color: "var(--text-primary)" }}>Rakshak</span>
            </Link>

            {/* Desktop nav */}
            <nav className="hidden md:flex items-center gap-0.5">
              {NAV_ITEMS.map((item) => {
                const active = pathname === item.href;
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 text-[0.875rem] font-medium rounded-lg transition-colors duration-150 ${navItemHoverClass}`}
                    style={navItemStyle(active)}
                  >
                    <Icon className="w-4 h-4" strokeWidth={1.5} />
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            {/* Right controls */}
            <div className="flex items-center gap-1">
              {/* Theme toggle */}
              <button
                onClick={toggleTheme}
                className="p-1.5 rounded-lg transition-colors duration-150"
                style={{ color: "var(--text-muted)" }}
                onMouseEnter={(e) => { e.currentTarget.style.color = "var(--brand)"; e.currentTarget.style.background = "var(--brand-soft)"; }}
                onMouseLeave={(e) => { e.currentTarget.style.color = "var(--text-muted)"; e.currentTarget.style.background = "transparent"; }}
                title={theme === "dark" ? "Light mode" : "Dark mode"}
              >
                {theme === "dark" ? <Sun className="w-4 h-4" strokeWidth={1.5} /> : <Moon className="w-4 h-4" strokeWidth={1.5} />}
              </button>

              {/* User dropdown */}
              <div className="relative">
                <button
                  onClick={() => setUserMenuOpen(!userMenuOpen)}
                  className="flex items-center gap-1.5 p-1 rounded-lg transition-colors duration-150"
                  style={{ color: "var(--text-secondary)" }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = "var(--surface-2)"; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
                >
                  <div
                    className="w-6 h-6 rounded-full flex items-center justify-center text-[0.65rem] font-bold text-white"
                    style={{ background: "var(--brand)" }}
                  >
                    {initials}
                  </div>
                  <span className="hidden sm:block text-[0.875rem] font-medium max-w-[100px] truncate" style={{ color: "var(--text-primary)" }}>
                    {user.full_name.split(" ")[0]}
                  </span>
                  <ChevronDown className="hidden sm:block w-3.5 h-3.5" strokeWidth={1.5} style={{ color: "var(--text-muted)" }} />
                </button>

                {userMenuOpen && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setUserMenuOpen(false)} />
                    <div
                      className="absolute right-0 mt-1.5 w-48 rounded-xl border overflow-hidden z-50"
                      style={{ background: "var(--surface-1)", borderColor: "var(--border)", boxShadow: "0 8px 24px rgba(0,0,0,0.12)" }}
                    >
                      <div className="px-3 py-2.5 border-b" style={{ borderColor: "var(--border)" }}>
                        <p className="text-[0.875rem] font-semibold" style={{ color: "var(--text-primary)" }}>{user.full_name}</p>
                        <p className="text-[0.75rem]" style={{ color: "var(--text-muted)" }}>{user.email || user.phone_number}</p>
                      </div>
                      <div className="py-1">
                        <button
                          onClick={() => { setUserMenuOpen(false); logout(); }}
                          className="w-full flex items-center gap-2 px-3 py-2 text-[0.875rem] transition-colors duration-150"
                          style={{ color: "var(--danger)" }}
                          onMouseEnter={(e) => { e.currentTarget.style.background = "var(--danger-soft)"; }}
                          onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
                        >
                          <LogOut className="w-4 h-4" strokeWidth={1.5} />
                          Sign out
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* Mobile hamburger */}
              <button
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className="md:hidden p-1.5 rounded-lg transition-colors duration-150"
                style={{ color: "var(--text-muted)" }}
                onMouseEnter={(e) => { e.currentTarget.style.background = "var(--surface-2)"; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
              >
                {mobileMenuOpen ? <X className="w-5 h-5" strokeWidth={1.5} /> : <Menu className="w-5 h-5" strokeWidth={1.5} />}
              </button>
            </div>
          </div>
        </div>

        {/* Mobile dropdown */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t" style={{ borderColor: "var(--border)", background: "var(--surface-1)" }}>
            <nav className="px-3 py-2 space-y-0.5">
              {NAV_ITEMS.map((item) => {
                const active = pathname === item.href;
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-2.5 px-3 py-2 text-[0.875rem] font-medium rounded-lg transition-colors duration-150 ${navItemHoverClass}`}
                    style={navItemStyle(active)}
                  >
                    <Icon className="w-4 h-4" strokeWidth={1.5} />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>
        )}
      </header>

      <main id="main-content" className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-5">
        {children}
      </main>
      <FloatingChatbot />
    </div>
  );
}
