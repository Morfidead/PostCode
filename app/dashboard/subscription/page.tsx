"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { requestData, requestApi, ApiError, isRecord, jsonInit } from "@/components/ui/api";
import { formatDate, formatMoney } from "@/components/ui/utils";

type SubStatus = "PENDING" | "ACTIVE" | "PAUSED" | "CANCELLED" | "EXPIRED";

interface Tariff {
  id: string;
  name: string;
  description: string;
  priceKopecks: string | null;
  billingPeriod: "MONTH" | "YEAR";
  active: boolean;
}

interface Subscription {
  id: string;
  status: SubStatus;
  tariffId: string;
  priceKopecks: string;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  tariff: Tariff;
}

interface Payment {
  id: string;
  subscriptionId: string | null;
  status: string;
  amountKopecks: string;
  createdAt: string;
}

function parseTariff(v: unknown): Tariff | null {
  if (!isRecord(v) || typeof v.id !== "string" || typeof v.name !== "string" || typeof v.description !== "string" || (v.billingPeriod !== "MONTH" && v.billingPeriod !== "YEAR") || typeof v.active !== "boolean") return null;
  return { id: v.id, name: v.name, description: v.description, priceKopecks: typeof v.priceKopecks === "string" ? v.priceKopecks : null, billingPeriod: v.billingPeriod, active: v.active };
}

function parseSubscription(v: unknown): Subscription | null {
  if (!isRecord(v) || typeof v.id !== "string" || typeof v.tariffId !== "string" || typeof v.priceKopecks !== "string") return null;
  const tariff = parseTariff(v.tariff);
  if (!tariff) return null;
  if (v.status !== "PENDING" && v.status !== "ACTIVE" && v.status !== "PAUSED" && v.status !== "CANCELLED" && v.status !== "EXPIRED") return null;
  return { id: v.id, status: v.status, tariffId: v.tariffId, priceKopecks: v.priceKopecks, currentPeriodStart: typeof v.currentPeriodStart === "string" ? v.currentPeriodStart : null, currentPeriodEnd: typeof v.currentPeriodEnd === "string" ? v.currentPeriodEnd : null, tariff };
}

function statusLabel(s: SubStatus | null): string {
  const map: Record<SubStatus, string> = { ACTIVE: "Активна", PAUSED: "Приостановлена", PENDING: "Ожидает оплаты", CANCELLED: "Отменена", EXPIRED: "Истекла" };
  return s ? (map[s] ?? s) : "Нет подписки";
}

function statusClass(s: SubStatus | null): string {
  if (s === "ACTIVE") return "is-active";
  if (s === "PAUSED") return "is-paused";
  if (s === "PENDING") return "is-pending";
  return "";
}

export default function SubscriptionPage() {
  const [tariffs, setTariffs] = useState<Tariff[]>([]);
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [pendingPayment, setPendingPayment] = useState<Payment | null>(null);
  const [selectedTariffId, setSelectedTariffId] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const selectedTariff = useMemo(() => tariffs.find((t) => t.id === selectedTariffId) ?? tariffs[0] ?? null, [tariffs, selectedTariffId]);

  const refresh = useCallback(async () => {
    const [tariffData, currentData, paymentsData] = await Promise.all([
      requestData<{ tariffs: unknown[] }>("/api/tariffs"),
      requestData<Record<string, unknown>>("/api/subscriptions/current"),
      requestData<{ payments: unknown[] }>("/api/payments/history").catch(() => ({ payments: [] })),
    ]);
    const tList = Array.isArray(tariffData.tariffs) ? tariffData.tariffs.map(parseTariff).filter((t): t is Tariff => t !== null && t.active) : [];
    setTariffs(tList);
    const sub = parseSubscription(currentData.subscription);
    setSubscription(sub);
    setSelectedTariffId((id) => {
      if (sub) return sub.tariffId;
      if (tList.some((t) => t.id === id)) return id;
      return tList[0]?.id ?? "";
    });
    const payments = Array.isArray(paymentsData.payments) ? paymentsData.payments.filter(isRecord) : [];
    if (sub) {
      const pending = payments.find((p) => {
        if (!isRecord(p)) return false;
        return typeof p.id === "string" && p.subscriptionId === sub.id && p.status === "PENDING";
      });
      setPendingPayment(pending && isRecord(pending) ? {
        id: String(pending.id),
        subscriptionId: typeof pending.subscriptionId === "string" ? pending.subscriptionId : null,
        status: String(pending.status),
        amountKopecks: String(pending.amountKopecks),
        createdAt: String(pending.createdAt),
      } : null);
    } else {
      setPendingPayment(null);
    }
  }, []);

  useEffect(() => {
    refresh()
      .catch((e) => setError(e instanceof Error ? e.message : "Ошибка загрузки."))
      .finally(() => setLoading(false));
  }, [refresh]);

  async function act<T>(action: () => Promise<T>, successMsg: string) {
    setBusy(true); setError(""); setNotice("");
    try {
      await action();
      setNotice(successMsg);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка запроса.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSubscribe() {
    if (!selectedTariff) return;
    await act(async () => {
      const data = await requestData<{ subscription: unknown }>("/api/subscriptions", jsonInit("POST", { tariffId: selectedTariff.id }));
      const sub = parseSubscription(data.subscription);
      if (!sub) throw new Error("Не удалось создать подписку.");
      await requestData<Record<string, unknown>>("/api/payments/demo", jsonInit("POST", { subscriptionId: sub.id, idempotencyKey: crypto.randomUUID() }));
    }, "Подписка оформлена. Demo-операция создана.");
  }

  async function handlePaymentAction(outcome: "confirm" | "fail") {
    if (!pendingPayment) return;
    await act(() => requestApi(`/api/payments/demo/${outcome}`, jsonInit("POST", { paymentId: pendingPayment.id })), outcome === "confirm" ? "Demo-операция подтверждена." : "Demo-операция отклонена.");
  }

  async function handleSubAction(action: "pause" | "resume" | "cancel") {
    if (!subscription) return;
    await act(() => requestApi(`/api/subscriptions/${action}`, jsonInit("POST", { subscriptionId: subscription.id })), action === "pause" ? "Подписка приостановлена." : action === "resume" ? "Подписка возобновлена." : "Подписка отменена.");
  }

  async function handleRenewal() {
    if (!subscription) return;
    await act(async () => {
      await requestData<Record<string, unknown>>("/api/payments/demo", jsonInit("POST", { subscriptionId: subscription.id, idempotencyKey: crypto.randomUUID() }));
    }, "Demo-операция продления создана.");
  }

  return (
    <div className="dash-page">
      <h1>Подписка</h1>
      <p className="dash-page-sub">Управляйте подпиской и просматривайте условия тарифа.</p>

      {error && <p className="dash-error" role="alert" style={{ marginBottom: 16 }}>{error}</p>}
      {notice && <p className="dash-notice" role="status" style={{ marginBottom: 16 }}>{notice}</p>}

      {loading ? (
        <div className="dash-loading">Загружаем данные подписки…</div>
      ) : subscription ? (
        <>
          {/* Current subscription */}
          <div className="dash-panel">
            <h2>Текущая подписка</h2>
            <div style={{ display: "grid", gap: 12 }}>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 20, alignItems: "flex-start", justifyContent: "space-between" }}>
                <div>
                  <p style={{ margin: "0 0 4px", fontSize: 18, fontFamily: "Georgia,serif", fontWeight: 500, color: "#14365e" }}>{subscription.tariff.name}</p>
                  <p style={{ margin: "0 0 10px", color: "#747884", fontSize: 12 }}>{subscription.tariff.description}</p>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
                    <span className={`dash-badge-status ${statusClass(subscription.status)}`}><i />{statusLabel(subscription.status)}</span>
                    <span style={{ color: "#9aa2a8", fontSize: 11 }}>·</span>
                    <span style={{ fontSize: 13, color: "#3f4750" }}>{formatMoney(subscription.priceKopecks)} / {subscription.tariff.billingPeriod === "YEAR" ? "год" : "месяц"}</span>
                  </div>
                </div>
                <div style={{ display: "grid", gap: 8, minWidth: 160 }}>
                  <div style={{ fontSize: 11, color: "#747884" }}>Начало периода<br /><b style={{ color: "#2b2d34", fontSize: 13 }}>{formatDate(subscription.currentPeriodStart)}</b></div>
                  <div style={{ fontSize: 11, color: "#747884" }}>Конец периода<br /><b style={{ color: "#2b2d34", fontSize: 13 }}>{formatDate(subscription.currentPeriodEnd)}</b></div>
                </div>
              </div>

              {/* Demo payment */}
              {pendingPayment && (
                <div className="dash-demo">
                  <div>
                    <b style={{ fontSize: 12 }}>DEMO · Ожидает обработки</b>
                    <p style={{ margin: "4px 0 0", fontSize: 11 }}>Сумма: {formatMoney(pendingPayment.amountKopecks)} · Реального списания нет</p>
                  </div>
                  <div style={{ display: "flex", gap: 10 }}>
                    <button className="dash-btn" disabled={busy} onClick={() => void handlePaymentAction("confirm")} type="button">Подтвердить</button>
                    <button className="dash-btn dash-btn--danger" disabled={busy} onClick={() => void handlePaymentAction("fail")} type="button">Отказать</button>
                  </div>
                </div>
              )}

              {/* Actions */}
              <div style={{ display: "flex", flexWrap: "wrap", gap: 10, paddingTop: 8, borderTop: "1px solid #e9e6df" }}>
                {subscription.status === "ACTIVE" && (
                  <>
                    <button className="dash-btn dash-btn--secondary" disabled={busy} onClick={() => void handleSubAction("pause")} type="button">Приостановить</button>
                    <button className="dash-btn dash-btn--secondary" disabled={busy || pendingPayment !== null} onClick={() => void handleRenewal()} type="button">Продлить · DEMO</button>
                    <button className="dash-btn dash-btn--danger" disabled={busy} onClick={() => void handleSubAction("cancel")} type="button">Отменить подписку</button>
                  </>
                )}
                {subscription.status === "PAUSED" && (
                  <>
                    <button className="dash-btn" disabled={busy} onClick={() => void handleSubAction("resume")} type="button">Возобновить</button>
                    <button className="dash-btn dash-btn--secondary" disabled={busy || pendingPayment !== null} onClick={() => void handleRenewal()} type="button">Продлить · DEMO</button>
                    <button className="dash-btn dash-btn--danger" disabled={busy} onClick={() => void handleSubAction("cancel")} type="button">Отменить подписку</button>
                  </>
                )}
                {subscription.status === "PENDING" && !pendingPayment && (
                  <button className="dash-btn" disabled={busy} onClick={() => void handleRenewal()} type="button">Создать demo-платёж</button>
                )}
                {subscription.status === "PENDING" && (
                  <button className="dash-btn dash-btn--danger" disabled={busy} onClick={() => void handleSubAction("cancel")} type="button">Отменить</button>
                )}
              </div>
            </div>
          </div>
        </>
      ) : (
        /* No subscription – tariff picker */
        <div className="dash-panel">
          <h2>Выбор тарифа</h2>
          <p style={{ color: "#747884", fontSize: 13, marginBottom: 20 }}>У вас нет активной подписки. Выберите тариф и подключите Почту Премиум.</p>
          {tariffs.length > 1 && (
            <label className="dash-form" style={{ maxWidth: 360, marginBottom: 16 }}>
              <span>Тариф</span>
              <select value={selectedTariff?.id ?? ""} onChange={(e) => setSelectedTariffId(e.target.value)}>
                {tariffs.map((t) => <option key={t.id} value={t.id}>{t.name} · {formatMoney(t.priceKopecks)} / {t.billingPeriod === "YEAR" ? "год" : "мес."}</option>)}
              </select>
            </label>
          )}
          {selectedTariff && (
            <div style={{ marginBottom: 20, padding: "16px 20px", border: "1px solid #e9e6df", borderRadius: 10, background: "#faf8f0", maxWidth: 480 }}>
              <p style={{ margin: "0 0 4px", fontWeight: 650, fontSize: 15 }}>{selectedTariff.name}</p>
              <p style={{ margin: "0 0 10px", color: "#747884", fontSize: 12 }}>{selectedTariff.description}</p>
              <span style={{ fontFamily: "Georgia,serif", fontSize: 28, color: "#1928dc" }}>{formatMoney(selectedTariff.priceKopecks)}</span>
              <span style={{ color: "#9aa2a8", fontSize: 12, marginLeft: 6 }}>/ {selectedTariff.billingPeriod === "YEAR" ? "год" : "месяц"}</span>
            </div>
          )}
          <button className="dash-btn" disabled={busy || !selectedTariff || !selectedTariff.priceKopecks} onClick={() => void handleSubscribe()} type="button">
            {busy ? "Подождите…" : `Подключить${selectedTariff?.priceKopecks ? ` за ${formatMoney(selectedTariff.priceKopecks)}` : ""}`}
          </button>
          <p style={{ marginTop: 12, color: "#9aa2a8", fontSize: 10 }}>DEMO: банковские сервисы не подключены, деньги не списываются.</p>
        </div>
      )}
    </div>
  );
}
