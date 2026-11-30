"use client";

import { useEffect, useState } from "react";
import { requestData, isRecord } from "@/components/ui/api";
import { formatDate, formatMoney } from "@/components/ui/utils";

interface Payment {
  id: string;
  subscriptionId: string | null;
  status: string;
  amountKopecks: string;
  createdAt: string;
}

interface SubHistoryRow {
  id: string;
  tariffName: string;
  status: string;
  periodEnd: string | null;
  createdAt: string;
}

export default function PaymentsPage() {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [subs, setSubs] = useState<SubHistoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([
      requestData<{ payments: unknown[] }>("/api/payments/history"),
      requestData<{ subscriptions: unknown[] }>("/api/subscriptions/history"),
    ])
      .then(([paymentsData, subsData]) => {
        setPayments(
          Array.isArray(paymentsData.payments)
            ? paymentsData.payments.filter(isRecord).map((p) => ({
                id: String(p.id ?? ""),
                subscriptionId: typeof p.subscriptionId === "string" ? p.subscriptionId : null,
                status: String(p.status ?? ""),
                amountKopecks: String(p.amountKopecks ?? "0"),
                createdAt: String(p.createdAt ?? ""),
              }))
            : [],
        );
        setSubs(
          Array.isArray(subsData.subscriptions)
            ? subsData.subscriptions.filter(isRecord).map((s) => ({
                id: String(s.id ?? ""),
                tariffName: isRecord(s.tariff) ? String(s.tariff.name ?? "Подписка") : "Подписка",
                status: String(s.status ?? ""),
                periodEnd: typeof s.currentPeriodEnd === "string" ? s.currentPeriodEnd : null,
                createdAt: String(s.createdAt ?? ""),
              }))
            : [],
        );
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Ошибка загрузки."))
      .finally(() => setLoading(false));
  }, []);

  const succeeded = payments.filter((p) => p.status === "SUCCEEDED");
  const total = succeeded.reduce((sum, p) => (sum += Number(p.amountKopecks) || 0), 0);

  return (
    <div className="dash-page">
      <h1>История платежей</h1>
      <p className="dash-page-sub">Все операции по вашему аккаунту. Demo-платежи не приводят к реальному списанию.</p>

      {error && <p className="dash-error" role="alert" style={{ marginBottom: 16 }}>{error}</p>}

      {loading ? (
        <div className="dash-loading">Загружаем платежи…</div>
      ) : (
        <>
          <div className="dash-cards">
            <div className="dash-card">
              <small>Всего операций</small>
              <b>{payments.length}</b>
              <span>за всё время</span>
            </div>
            <div className="dash-card">
              <small>Успешных</small>
              <b>{succeeded.length}</b>
              <span>операций</span>
            </div>
            <div className="dash-card">
              <small>Сумма</small>
              <b>{formatMoney(total)}</b>
              <span>demo-операций</span>
            </div>
          </div>

          <div className="dash-panel">
            <h2>Платежи</h2>
            {payments.length === 0 ? (
              <div className="dash-empty">Платежей пока нет. Подключите подписку, чтобы увидеть операции.</div>
            ) : (
              <div className="dash-table-wrap">
                <table className="dash-table">
                  <thead>
                    <tr>
                      <th>Дата</th>
                      <th>Назначение</th>
                      <th>Сумма</th>
                      <th>Статус</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payments.map((p) => (
                      <tr key={p.id}>
                        <td style={{ whiteSpace: "nowrap" }}>{formatDate(p.createdAt)}</td>
                        <td>{p.subscriptionId ? `Продление подписки · ${subs.find((s) => s.id === p.subscriptionId)?.tariffName ?? "Подписка"}` : "Подписка"}</td>
                        <td style={{ whiteSpace: "nowrap", fontWeight: 650 }}>{formatMoney(p.amountKopecks)}</td>
                        <td>
                          <span className={`dash-badge-status ${p.status === "SUCCEEDED" ? "is-active" : p.status === "FAILED" ? "is-failed" : "is-pending"}`}>
                            <i />
                            {p.status === "SUCCEEDED" ? "Успешно" : p.status === "FAILED" ? "Ошибка" : "Ожидание"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="dash-panel">
            <h2>История подписок</h2>
            {subs.length === 0 ? (
              <div className="dash-empty">История подписок пуста.</div>
            ) : (
              <div className="dash-table-wrap">
                <table className="dash-table">
                  <thead>
                    <tr>
                      <th>Дата</th>
                      <th>Тариф</th>
                      <th>Период до</th>
                      <th>Статус</th>
                    </tr>
                  </thead>
                  <tbody>
                    {subs.map((s) => (
                      <tr key={s.id}>
                        <td style={{ whiteSpace: "nowrap" }}>{formatDate(s.createdAt)}</td>
                        <td>{s.tariffName}</td>
                        <td style={{ whiteSpace: "nowrap" }}>{formatDate(s.periodEnd)}</td>
                        <td>
                          <span className={`dash-badge-status ${s.status === "ACTIVE" ? "is-active" : s.status === "PAUSED" ? "is-paused" : ""}`}>
                            <i />
                            {s.status === "ACTIVE" ? "Активна" : s.status === "PAUSED" ? "Пауза" : s.status === "PENDING" ? "Ожидает" : s.status === "CANCELLED" ? "Отменена" : s.status === "EXPIRED" ? "Истекла" : s.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <p className="dash-hint" style={{ marginTop: 4 }}>DEMO: банковские сервисы не подключены, деньги не списываются.</p>
        </>
      )}
    </div>
  );
}
