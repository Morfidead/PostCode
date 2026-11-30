"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { DashboardBadge } from "./dashboard-ui";

interface SidebarProps {
  isOpen: boolean;
  onNavigate: () => void;
}

const ADMIN_NAV = [
  { href: "/admin", icon: "◫", label: "Обзор" },
  { href: "/admin/users", icon: "◉", label: "Пользователи" },
  { href: "/admin/subscriptions", icon: "✳", label: "Подписки" },
  { href: "/admin/payments", icon: "₽", label: "Платежи" },
  { href: "/admin/companies", icon: "⌂", label: "Компании" },
  { href: "/admin/tariffs", icon: "▣", label: "Тарифы" },
  { href: "/admin/analytics", icon: "◈", label: "Аналитика" },
];

export function DashboardSidebar({ isOpen, onNavigate }: SidebarProps) {
  const pathname = usePathname();

  return (
    <aside
      aria-label="Навигация панели"
      className={`dashboard-sidebar${isOpen ? " dashboard-sidebar--open" : ""}`}
    >
      <Link className="dashboard-brand" href="/admin" onClick={onNavigate}>
        <span aria-hidden="true" className="dashboard-brand-mark">П</span>
        <span className="dashboard-brand-name">PostCode</span>
        <DashboardBadge>ADMIN</DashboardBadge>
      </Link>
      <nav aria-label="Разделы">
        {ADMIN_NAV.map((item) => {
          const isActive = item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`dashboard-nav-link${isActive ? " dashboard-nav-link--active" : ""}`}
              onClick={onNavigate}
              aria-current={isActive ? "page" : undefined}
            >
              <span aria-hidden="true" className="dashboard-nav-icon">{item.icon}</span>
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
      <div className="dashboard-sidebar-footer">
        <Link href="/dashboard" style={{ color: "#747884", fontSize: 11, display: "block", marginBottom: 6 }}>Личный кабинет ↗</Link>
        <Link href="/premium" style={{ color: "#747884", fontSize: 11, display: "block" }}>Сайт продукта ↗</Link>
        <p style={{ marginTop: 8 }}>Данные из PostCode API</p>
      </div>
    </aside>
  );
}
