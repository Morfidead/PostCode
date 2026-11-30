"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { requestData, isRecord, ApiError, useSession } from "@/components/ui/api";
import { formatDate, formatMoney } from "@/components/ui/utils";

type SubStatus = "PENDING" | "ACTIVE" | "PAUSED" | "CANCELLED" | "EXPIRED";

interface Overview {
  subscription: {
    id: string;
    status: SubStatus;
    tariffName: string;
    priceKopecks: string | null;
    periodEnd: string | null;
  } | null;
  payments: {
    id: string;
    amountKopecks: string;
    status: string;
    createdAt: string;
  }[];
  bonuses: { id: string; title: string; category: string }[];
}

function statusClass(s: SubStatus | null): string {
  if (s === "ACTIVE") return "is-active";
  if (s === "PAUSED") return "is-paused";
  if (s === "PENDING") return "is-pending";
  return "";
}

function statusLabel(s: SubStatus | null): string {
  const map: Record<SubStatus, string> = { ACTIVE: "Активна", PAUSED: "Пауза", PENDING: "Ожидает", CANCELLED: "Отменена", EXPIRED: "Истекла" };
  return s ? (map[s] ?? s) : "Нет";
}

export default function DashboardPage() {
  const { user } = useSession();
  const [overview, setOverview] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function load() {
      try {
        const [subData, paymentsData, bonusesData] = await Promise.all([
          requestData<Record<string, unknown>>("/api/subscriptions/current"),
          requestData<Record<string, unknown>>("/api/payments/history"),
          requestData<Record<string, unknown>>("/api/bonuses/available"),
        ]);

        const sub = isRecord(subData.subscription)
          ? {
              id: String(subData.subscription.id ?? ""),
              status: (subData.subscription.status ?? "CANCELLED") as SubStatus,
              tariffName: isRecord(subData.subscription.tariff) ? String(subData.subscription.tariff.name ?? "Подписка") : "Подписка",
              priceKopecks: typeof subData.subscription.priceKopecks === "string" ? subData.subscription.priceKopecks : null,
              periodEnd: typeof subData.subscription.currentPeriodEnd === "string" ? subData.subscription.currentPeriodEnd : null,
            }
          : null;

        const payments = Array.isArray(paymentsData.payments)
          ? paymentsData.payments.slice(0, 5).filter(isRecord).map((p) => ({
              id: String(p.id ?? ""),
              amountKopecks: String(p.amountKopecks ?? "0"),
              status: String(p.status ?? ""),
              createdAt: String(p.createdAt ?? ""),
            }))
          : [];

        const bonuses = Array.isArray(bonusesData.bonuses)
          ? bonusesData.bonuses.slice(0, 4).filter(isRecord).map((b) => ({
              id: String(b.id ?? ""),
              title: String(b.title ?? "Бонус"),
              category: String(b.category ?? ""),
            }))
          : [];

        setOverview({ subscription: sub, payments, bonuses });
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          setOverview({ subscription: null, payments: [], bonuses: [] });
        } else {
          setError(err instanceof Error ? err.message : "Ошибка загрузки.");
        }
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, []);

  return (
    <div className="dash-page">
      <h1>Добрый день{user?.firstName ? `, ${user.firstName}` : ""}!</h1>
      <p className="dash-page-sub">Обзор вашего аккаунта Почты Премиум</p>

      {error && <p className="dash-error" role="alert">{error}</p>}

      {loading ? (
        <div className="dash-loading">Загружаем данные…</div>
      ) : (
        <>
          {/* Quick stats */}
          <div className="dash-cards">
            <div className="dash-card" style={{ borderLeft: "3px solid #1928dc" }}>
              <small>Подписка</small>
              <b style={{ fontSize: 18, marginTop: 8 }}>{overview?.subscription?.tariffName ?? "Нет активной"}</b>
              {overview?.subscription && (
                <span className={`dash-badge-status ${statusClass(overview.subscription.status)}`} style={{ marginTop: 8 }}>
                  <i />{statusLabel(overview.subscription.status)}
                </span>
              )}
            </div>
            <div className="dash-card">
              <small>Стоимость</small>
              <b>{overview?.subscription?.priceKopecks ? formatMoney(overview.subscription.priceKopecks) : "—"}</b>
              <span>в месяц</span>
            </div>
            <div className="dash-card">
              <small>Период до</small>
              <b style={{ fontSize: 18, marginTop: 8 }}>{formatDate(overview?.subscription?.periodEnd)}</b>
              <span>текущий период</span>
            </div>
            <div className="dash-card">
              <small>Доступно бонусов</small>
              <b>{overview?.bonuses?.length ?? 0}</b>
              <span>предложений</span>
            </div>
          </div>

          {/* Subscription status */}
          <div className="dash-panel">
            <h2>Подписка</h2>
            {overview?.subscription ? (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "center", justifyContent: "space-between" }}>
                <div>
                  <p style={{ margin: "0 0 6px", fontWeight: 650, fontSize: 15, color: "#2b2d34" }}>{overview.subscription.tariffName}</p>
                  <p style={{ margin: "0 0 10px", color: "#747884", fontSize: 12 }}>
                    {overview.subscription.priceKopecks ? formatMoney(overview.subscription.priceKopecks) : "—"} · период до {formatDate(overview.subscription.periodEnd)}
                  </p>
                  <span className={`dash-badge-status ${statusClass(overview.subscription.status)}`}>
                    <i />{statusLabel(overview.subscription.status)}
                  </span>
                </div>
                <Link href="/dashboard/subscription" className="dash-btn">Управление подпиской</Link>
              </div>
            ) : (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "center", justifyContent: "space-between" }}>
                <p style={{ margin: 0, color: "#747884", fontSize: 13 }}>У вас нет активной подписки. Выберите тариф и подключите Почту Премиум.</p>
                <Link href="/dashboard/subscription" className="dash-btn">Выбрать тариф</Link>
              </div>
            )}
          </div>

          {/* Recent payments */}
          <div className="dash-panel">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <h2 style={{ margin: 0 }}>Последние платежи</h2>
              <Link href="/dashboard/payments" style={{ color: "#1928dc", fontSize: 11, fontWeight: 700 }}>Все платежи →</Link>
            </div>
            {overview?.payments && overview.payments.length > 0 ? (
              <div className="dash-table-wrap">
                <table className="dash-table">
                  <thead>
                    <tr>
                      <th>Дата</th>
                      <th>Сумма</th>
                      <th>Статус</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overview.payments.map((p) => (
                      <tr key={p.id}>
                        <td>{formatDate(p.createdAt)}</td>
                        <td>{formatMoney(p.amountKopecks)}</td>
                        <td>
                          <span className={`dash-badge-status ${p.status === "SUCCEEDED" ? "is-active" : p.status === "FAILED" ? "is-failed" : "is-pending"}`}>
                            <i />
                            {p.status === "SUCCEEDED" ? "Успешно" : p.status === "FAILED" ? "Ошибка" : p.status === "PENDING" ? "Ожидание" : p.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="dash-hint">Платежи пока отсутствуют.</p>
            )}
          </div>

          {/* Bonuses */}
          {overview?.bonuses && overview.bonuses.length > 0 && (
            <div className="dash-panel">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
                <h2 style={{ margin: 0 }}>Доступные бонусы</h2>
                <Link href="/dashboard/bonuses" style={{ color: "#1928dc", fontSize: 11, fontWeight: 700 }}>Все бонусы →</Link>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 12 }}>
                {overview.bonuses.map((b) => (
                  <div key={b.id} style={{ padding: "14px 16px", border: "1px solid #e9e6df", borderRadius: 10, background: "#faf8f0" }}>
                    <small style={{ color: "#9aa2a8", fontSize: 10, fontWeight: 700, letterSpacing: "1px", textTransform: "uppercase" }}>{b.category}</small>
                    <p style={{ margin: "6px 0 0", fontSize: 13, fontWeight: 650, color: "#2b2d34" }}>{b.title}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Quick links */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: 12, marginTop: 8 }}>
            {[
              { href: "/dashboard/subscription", icon: "✳", label: "Управление подпиской" },
              { href: "/dashboard/payments", icon: "₽", label: "История платежей" },
              { href: "/dashboard/bonuses", icon: "◈", label: "Бонусы" },
              { href: "/dashboard/profile", icon: "◉", label: "Профиль и пароль" },
              { href: "/dashboard/corporate", icon: "⌂", label: "Корпоративный аккаунт" },
            ].map((link) => (
              <Link
                key={link.href}
                href={link.href}
                style={{ display: "flex", alignItems: "center", gap: 11, padding: "14px 16px", border: "1px solid #e9e6df", borderRadius: 10, background: "white", color: "#2b2d34", textDecoration: "none", fontSize: 13, fontWeight: 650, transition: "box-shadow .15s" }}
              >
                <span style={{ width: 32, height: 32, display: "grid", placeItems: "center", borderRadius: 8, background: "#eef1ff", color: "#1928dc", fontSize: 16, flexShrink: 0 }}>{link.icon}</span>
                {link.label}
              </Link>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
