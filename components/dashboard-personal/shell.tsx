"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import { useSession, signOut } from "@/components/ui/api";

const NAV = [
  { href: "/dashboard", icon: "◫", label: "Обзор" },
  { href: "/dashboard/subscription", icon: "✳", label: "Подписка" },
  { href: "/dashboard/payments", icon: "₽", label: "Платежи" },
  { href: "/dashboard/bonuses", icon: "◈", label: "Бонусы" },
  { href: "/dashboard/profile", icon: "◉", label: "Профиль" },
  { href: "/dashboard/corporate", icon: "⌂", label: "Компания" },
];

export function DashboardPersonalShell({ children }: { children: ReactNode }) {
  const { user, state } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    if (state === "anonymous") {
      router.replace("/auth");
    }
  }, [state, router]);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await signOut();
    } finally {
      router.replace("/auth");
    }
  }

  if (state === "loading") {
    return (
      <div className="dash" style={{ display: "grid", placeItems: "center", minHeight: "100dvh" }}>
        <p style={{ color: "#747884", fontSize: 14 }}>Загрузка…</p>
      </div>
    );
  }

  const initials = user
    ? `${user.firstName?.[0] ?? user.fullName[0] ?? "П"}${user.lastName?.[0] ?? ""}`.toLocaleUpperCase("ru-RU")
    : "П";

  return (
    <div className="dash" style={{ display: "flex" }}>
      {sidebarOpen && (
        <button
          aria-label="Закрыть меню"
          className="dash-backdrop"
          onClick={() => setSidebarOpen(false)}
          type="button"
        />
      )}

      {/* Sidebar */}
      <aside className={`dash-sidebar${sidebarOpen ? " is-open" : ""}`} aria-label="Навигация кабинета">
        <Link className="dash-brand" href="/dashboard" onClick={() => setSidebarOpen(false)}>
          <span className="dash-brand-mark" aria-hidden="true">П</span>
          <span className="dash-brand-name">PostCode</span>
          <span className="dash-badge">КАБИНЕТ</span>
        </Link>

        <nav aria-label="Разделы кабинета">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`dash-nav-link${pathname === item.href ? " is-active" : ""}`}
              onClick={() => setSidebarOpen(false)}
            >
              <span className="dash-nav-icon" aria-hidden="true">{item.icon}</span>
              <span>{item.label}</span>
            </Link>
          ))}
        </nav>

        <div className="dash-sidebar-footer">
          <Link href="/" style={{ color: "#747884", fontSize: 11, display: "block", marginBottom: 6 }}>← На сайт</Link>
          <Link href="/admin" style={{ color: "#747884", fontSize: 11, display: user?.role === "ADMIN" ? "block" : "none" }}>Администрирование ↗</Link>
        </div>
      </aside>

      {/* Main workspace */}
      <div className="dash-workspace">
        <header className="dash-header">
          <div className="dash-header-start">
            <button
              className="dash-menu-toggle"
              aria-expanded={sidebarOpen}
              aria-label={sidebarOpen ? "Закрыть меню" : "Открыть меню"}
              onClick={() => setSidebarOpen((v) => !v)}
              type="button"
            >
              ☰
            </button>
            <span className="dash-header-title">Личный кабинет</span>
          </div>
          <div className="dash-user">
            {user && (
              <>
                <div className="dash-avatar" aria-hidden="true">{initials}</div>
                <div>
                  <span className="dash-user-name">{user.fullName}</span>
                  <span className="dash-user-email">{user.email}</span>
                </div>
              </>
            )}
            <button className="dash-logout" onClick={() => void handleLogout()} disabled={loggingOut} type="button">
              {loggingOut ? "…" : "Выйти"}
            </button>
          </div>
        </header>

        <main style={{ flex: 1 }}>{children}</main>
      </div>
    </div>
  );
}
