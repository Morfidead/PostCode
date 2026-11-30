"use client";

import { useState } from "react";
import Link from "next/link";

const NAV_LINKS = [
  { href: "/", label: "Главная" },
  { href: "/premium", label: "Почта Премиум" },
  { href: "/tariffs", label: "Тарифы" },
];

export function SiteNav() {
  const [open, setOpen] = useState(false);

  return (
    <header className="site-header">
      <div className="p-container header-inner">
        <Link className="brand" href="/">
          <span className="brand-mark" aria-hidden="true">П</span>
          <span>почта<strong>премиум</strong></span>
        </Link>

        <button
          className="mobile-menu-toggle"
          aria-expanded={open}
          aria-label={open ? "Закрыть меню" : "Открыть меню"}
          onClick={() => setOpen((v) => !v)}
          type="button"
        >
          {open ? "Закрыть ✕" : "Меню ☰"}
        </button>

        <nav
          id="main-nav"
          aria-label="Основная навигация"
          className={`primary-navigation${open ? " is-open" : ""}`}
        >
          {NAV_LINKS.map((link) => (
            <Link key={link.href} href={link.href} onClick={() => setOpen(false)}>
              {link.label}
            </Link>
          ))}
        </nav>

        <Link
          className="button button-secondary"
          href="/dashboard"
          onClick={() => setOpen(false)}
          style={{ minHeight: 40, fontSize: 13 }}
        >
          Личный кабинет
        </Link>
      </div>
    </header>
  );
}
