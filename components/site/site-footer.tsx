import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="footer">
      <div className="p-container" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 16, minHeight: 72, padding: "16px 0" }}>
        <Link className="brand" href="/" style={{ color: "white", fontSize: 13 }}>
          <span className="brand-mark" aria-hidden="true" style={{ width: 29, height: 29, background: "#244968", fontSize: 16 }}>П</span>
          <span>почта<strong style={{ color: "#e0b696" }}>премиум</strong></span>
        </Link>
        <p style={{ maxWidth: 460, color: "#9eafbf", fontSize: 10, lineHeight: 1.6, textAlign: "center", margin: 0 }}>
          Демонстрационная концепция. Условия и цены требуют подтверждения. Не является публичной офертой.
        </p>
        <nav aria-label="Вспомогательная навигация" style={{ display: "flex", gap: 20 }}>
          <Link href="/premium" style={{ color: "#cbd6df", fontSize: 11 }}>Почта Премиум</Link>
          <Link href="/tariffs" style={{ color: "#cbd6df", fontSize: 11 }}>Тарифы</Link>
          <Link href="/dashboard" style={{ color: "#cbd6df", fontSize: 11 }}>Кабинет</Link>
        </nav>
      </div>
    </footer>
  );
}
