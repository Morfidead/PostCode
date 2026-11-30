"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { formatMoneyString } from "@/lib/finance";
import { AuthPanel } from "./auth-panel";

type SubscriptionStatus = "PENDING" | "ACTIVE" | "PAUSED" | "CANCELLED" | "EXPIRED";
type PaymentStatus = "PENDING" | "SUCCEEDED" | "FAILED";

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
  tariffId: string;
  status: SubscriptionStatus;
  priceKopecks: string;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  tariff: Tariff;
}

interface DemoPayment {
  id: string;
  subscriptionId: string | null;
  status: PaymentStatus;
  amountKopecks: string;
  createdAt: string;
}

interface Bonus {
  id: string;
  title: string;
  description: string;
  terms: string;
  category: string;
  demoOnly: boolean;
}

interface Activity {
  id: string;
  title: string;
  detail: string;
  createdAt: string;
  type: "Подписка" | "Демо-платёж" | "Бонус";
}

interface Props {
  onPriceChange: (price: string | null) => void;
  onSubscriptionStatusChange: (status: "inactive" | "pending" | "active" | "paused") => void;
}

class ApiRequestError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
    this.name = "ApiRequestError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function dataObject(payload: unknown): Record<string, unknown> {
  if (!isRecord(payload) || !isRecord(payload.data)) {
    throw new Error("Сервер вернул некорректный ответ.");
  }
  return payload.data;
}

function parseList<T>(
  value: unknown,
  parseItem: (item: unknown) => T | null,
): T[] {
  return Array.isArray(value)
    ? value.map(parseItem).filter((item): item is T => item !== null)
    : [];
}

function parseTariff(value: unknown): Tariff | null {
  if (!isRecord(value)) return null;
  if (
    typeof value.id !== "string" ||
    typeof value.name !== "string" ||
    typeof value.description !== "string" ||
    (value.priceKopecks !== null && typeof value.priceKopecks !== "string") ||
    (value.billingPeriod !== "MONTH" && value.billingPeriod !== "YEAR") ||
    typeof value.active !== "boolean"
  ) return null;
  return {
    id: value.id,
    name: value.name,
    description: value.description,
    priceKopecks: value.priceKopecks,
    billingPeriod: value.billingPeriod,
    active: value.active,
  };
}

function parseSubscription(value: unknown): Subscription | null {
  if (!isRecord(value)) return null;
  const tariff = parseTariff(value.tariff);
  if (
    typeof value.id !== "string" ||
    typeof value.tariffId !== "string" ||
    typeof value.priceKopecks !== "string" ||
    !tariff ||
    (value.status !== "PENDING" &&
      value.status !== "ACTIVE" &&
      value.status !== "PAUSED" &&
      value.status !== "CANCELLED" &&
      value.status !== "EXPIRED") ||
    (value.currentPeriodStart !== null && typeof value.currentPeriodStart !== "string") ||
    (value.currentPeriodEnd !== null && typeof value.currentPeriodEnd !== "string")
  ) return null;
  return {
    id: value.id,
    tariffId: value.tariffId,
    status: value.status,
    priceKopecks: value.priceKopecks,
    currentPeriodStart: value.currentPeriodStart,
    currentPeriodEnd: value.currentPeriodEnd,
    tariff,
  };
}

function parsePayment(value: unknown): DemoPayment | null {
  if (!isRecord(value)) return null;
  if (
    typeof value.id !== "string" ||
    (value.subscriptionId !== null && typeof value.subscriptionId !== "string") ||
    typeof value.amountKopecks !== "string" ||
    typeof value.createdAt !== "string" ||
    (value.status !== "PENDING" && value.status !== "SUCCEEDED" && value.status !== "FAILED")
  ) return null;
  return {
    id: value.id,
    subscriptionId: value.subscriptionId,
    status: value.status,
    amountKopecks: value.amountKopecks,
    createdAt: value.createdAt,
  };
}

function parseBonus(value: unknown): Bonus | null {
  if (!isRecord(value)) return null;
  if (
    typeof value.id !== "string" ||
    typeof value.title !== "string" ||
    typeof value.description !== "string" ||
    typeof value.terms !== "string" ||
    typeof value.category !== "string" ||
    typeof value.demoOnly !== "boolean"
  ) return null;
  return {
    id: value.id,
    title: value.title,
    description: value.description,
    terms: value.terms,
    category: value.category,
    demoOnly: value.demoOnly,
  };
}

async function requestApi(url: string, init?: RequestInit): Promise<unknown> {
  const response = await fetch(url, { ...init, credentials: "same-origin" });
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new ApiRequestError(response.status, "Сервер вернул некорректный ответ.");
  }
  if (!response.ok) {
    const body = isRecord(payload) && isRecord(payload.error) ? payload.error : null;
    const message = body && typeof body.message === "string"
      ? body.message
      : "Не удалось выполнить запрос.";
    throw new ApiRequestError(response.status, message);
  }
  return payload;
}

function statusLabel(status: SubscriptionStatus | null): string {
  if (status === "PENDING") return "Ожидает demo-платёж";
  if (status === "ACTIVE") return "Активна";
  if (status === "PAUSED") return "Пауза";
  if (status === "EXPIRED") return "Истекла";
  if (status === "CANCELLED") return "Отменена";
  return "Не подключена";
}

function statusClass(status: SubscriptionStatus | null): string {
  if (status === "ACTIVE") return "active";
  if (status === "PAUSED") return "paused";
  if (status === "PENDING") return "pending";
  return "inactive";
}

function dateLabel(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : new Intl.DateTimeFormat("ru-RU", { dateStyle: "medium" }).format(date);
}

function activityRows(
  subscriptions: unknown,
  payments: unknown,
  bonuses: unknown,
): Activity[] {
  const rows: Activity[] = [];
  if (Array.isArray(subscriptions)) {
    for (const item of subscriptions) {
      if (!isRecord(item) || typeof item.id !== "string" || typeof item.createdAt !== "string") continue;
      const tariff = isRecord(item.tariff) && typeof item.tariff.name === "string" ? item.tariff.name : "Подписка";
      const status = typeof item.status === "string" ? item.status : "неизвестно";
      const endDate = typeof item.currentPeriodEnd === "string" ? dateLabel(item.currentPeriodEnd) : "—";
      rows.push({
        id: `subscription-${item.id}`,
        title: tariff,
        detail: `Статус: ${status} · период до ${endDate}`,
        createdAt: item.createdAt,
        type: "Подписка",
      });
    }
  }
  if (Array.isArray(payments)) {
    for (const item of payments) {
      if (
        !isRecord(item) ||
        typeof item.id !== "string" ||
        typeof item.amountKopecks !== "string" ||
        !/^-?\d+$/.test(item.amountKopecks) ||
        typeof item.createdAt !== "string"
      ) continue;
      const status = typeof item.status === "string" ? item.status : "неизвестно";
      rows.push({
        id: `payment-${item.id}`,
        title: `Demo-платёж · ${formatMoneyString(item.amountKopecks)}`,
        detail: `Статус: ${status} · реального списания нет`,
        createdAt: item.createdAt,
        type: "Демо-платёж",
      });
    }
  }
  if (Array.isArray(bonuses)) {
    for (const item of bonuses) {
      if (!isRecord(item) || typeof item.id !== "string" || typeof item.activatedAt !== "string") continue;
      const bonus = isRecord(item.bonus) && typeof item.bonus.title === "string" ? item.bonus.title : "Бонус";
      const status = typeof item.status === "string" ? item.status : "неизвестно";
      rows.push({
        id: `bonus-${item.id}`,
        title: bonus,
        detail: `Активация: ${status} · срок до ${dateLabel(typeof item.expiresAt === "string" ? item.expiresAt : null)}`,
        createdAt: item.activatedAt,
        type: "Бонус",
      });
    }
  }
  return rows.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, 10);
}

export function PersonalAccountPanel({
  onPriceChange,
  onSubscriptionStatusChange,
}: Props) {
  const [authEpoch, setAuthEpoch] = useState(0);
  const [tariffs, setTariffs] = useState<Tariff[]>([]);
  const [selectedTariffId, setSelectedTariffId] = useState("");
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [pendingPayment, setPendingPayment] = useState<DemoPayment | null>(null);
  const [availableBonuses, setAvailableBonuses] = useState<Bonus[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const selectedTariff = useMemo(
    () => tariffs.find((tariff) => tariff.id === selectedTariffId) ?? tariffs[0] ?? null,
    [selectedTariffId, tariffs],
  );

  const refresh = useCallback(async () => {
    try {
      const tariffPayload = dataObject(await requestApi("/api/tariffs"));
      const nextTariffs = parseList(tariffPayload.tariffs, parseTariff);
      setTariffs(nextTariffs);

      try {
        await requestApi("/api/auth/me");
      } catch (requestError) {
        if (requestError instanceof ApiRequestError && requestError.status === 401) {
          setSubscription(null);
          setPendingPayment(null);
          setAvailableBonuses([]);
          setActivities([]);
          setSelectedTariffId(nextTariffs[0]?.id ?? "");
          onSubscriptionStatusChange("inactive");
          onPriceChange(nextTariffs[0]?.priceKopecks ?? null);
          return;
        }
        throw requestError;
      }

      const currentPayload = dataObject(await requestApi("/api/subscriptions/current"));
      const current = currentPayload.subscription === null
        ? null
        : parseSubscription(currentPayload.subscription);
      setSubscription(current);
      const tariffId = current?.tariffId ?? nextTariffs[0]?.id ?? "";
      setSelectedTariffId(tariffId);
      onSubscriptionStatusChange(
        current?.status === "ACTIVE"
          ? "active"
          : current?.status === "PAUSED"
            ? "paused"
            : current?.status === "PENDING"
              ? "pending"
              : "inactive",
      );
      onPriceChange(current?.priceKopecks ?? nextTariffs.find((tariff) => tariff.id === tariffId)?.priceKopecks ?? null);

      const [paymentsPayload, bonusesPayload, subscriptionsPayload, bonusHistoryPayload] = await Promise.all([
        requestApi("/api/payments/history").then(dataObject),
        requestApi("/api/bonuses/available").then(dataObject),
        requestApi("/api/subscriptions/history").then(dataObject),
        requestApi("/api/bonuses/history").then(dataObject),
      ]);
      const paymentList = parseList(paymentsPayload.payments, parsePayment);
      setPendingPayment(
        current
          ? paymentList.find((payment) => payment.subscriptionId === current.id && payment.status === "PENDING") ?? null
          : null,
      );
      setAvailableBonuses(parseList(bonusesPayload.bonuses, parseBonus));
      setActivities(activityRows(
        subscriptionsPayload.subscriptions,
        paymentsPayload.payments,
        bonusHistoryPayload.activations,
      ));
    } finally {
      setLoading(false);
    }
  }, [onPriceChange, onSubscriptionStatusChange]);

  useEffect(() => {
    void refresh().catch((loadError: unknown) => {
      setError(loadError instanceof Error ? loadError.message : "Не удалось загрузить данные кабинета.");
    });
  }, [authEpoch, refresh]);

  function handleAuthChange() {
    setError("");
    setLoading(true);
    setSubscription(null);
    setPendingPayment(null);
    setAvailableBonuses([]);
    setActivities([]);
    setAuthEpoch((value) => value + 1);
  }

  async function createPayment(subscriptionId: string) {
    const payload = dataObject(await requestApi("/api/payments/demo", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        subscriptionId,
        idempotencyKey: crypto.randomUUID(),
      }),
    }));
    const payment = parsePayment(payload.payment);
    if (!payment) throw new Error("Не удалось создать demo-платёж.");
    setPendingPayment(payment);
    setNotice("Создана демонстрационная операция. Реальное списание не выполняется.");
  }

  async function handleSubscribe() {
    if (!selectedTariff) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const payload = dataObject(await requestApi("/api/subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tariffId: selectedTariff.id }),
      }));
      const created = parseSubscription(payload.subscription);
      if (!created) throw new Error("Не удалось создать подписку.");
      setSubscription(created);
      onSubscriptionStatusChange("pending");
      onPriceChange(created.priceKopecks);
      await createPayment(created.id);
      await refresh();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Не удалось подключить подписку.");
      await refresh().catch(() => undefined);
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateRenewalPayment() {
    if (!subscription) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await createPayment(subscription.id);
      await refresh();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Не удалось создать demo-платёж.");
    } finally {
      setBusy(false);
    }
  }

  async function handlePaymentTransition(outcome: "confirm" | "fail") {
    if (!pendingPayment) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await requestApi(`/api/payments/demo/${outcome}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentId: pendingPayment.id }),
      });
      setNotice(outcome === "confirm"
        ? "Demo-операция подтверждена. Реального списания не было."
        : "Смоделирован неуспешный demo-платёж. Реального списания не было.");
      await refresh();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Не удалось обработать demo-платёж.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSubscriptionAction(action: "pause" | "resume" | "cancel") {
    if (!subscription) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await requestApi(`/api/subscriptions/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subscriptionId: subscription.id }),
      });
      setNotice(
        action === "pause"
          ? "Подписка приостановлена."
          : action === "resume"
            ? "Подписка возобновлена."
            : "Подписка отменена.",
      );
      await refresh();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Не удалось изменить подписку.");
    } finally {
      setBusy(false);
    }
  }

  async function handleBonusActivation(bonusId: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await requestApi(`/api/bonuses/${bonusId}/activate`, { method: "POST" });
      setNotice("Бонус активирован в рамках текущей подписки.");
      await refresh();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Не удалось активировать бонус.");
    } finally {
      setBusy(false);
    }
  }

  const price = subscription?.priceKopecks ?? selectedTariff?.priceKopecks ?? null;
  const periodLabel = subscription?.tariff.billingPeriod === "YEAR" || selectedTariff?.billingPeriod === "YEAR"
    ? "год"
    : "месяц";
  const currentStatus = subscription?.status ?? null;

  return (
    <>
      <article className="account-card">
        <AuthPanel onAuthChange={handleAuthChange} />
        <hr />
        {loading && !subscription ? (
          <p className="commerce-hint" role="status">Загружаем подписку…</p>
        ) : (
          <>
            {!subscription && tariffs.length > 1 && (
              <label className="commerce-select">
                Тариф
                <select
                  value={selectedTariff?.id ?? ""}
                  onChange={(event) => {
                    const tariff = tariffs.find((item) => item.id === event.target.value);
                    setSelectedTariffId(event.target.value);
                    onPriceChange(tariff?.priceKopecks ?? null);
                  }}
                >
                  {tariffs.map((tariff) => <option key={tariff.id} value={tariff.id}>{tariff.name}</option>)}
                </select>
              </label>
            )}
            <div className="plan-row">
              <span className="plan-icon">✳</span>
              <span>
                <b>{subscription?.tariff.name ?? selectedTariff?.name ?? "Почта Премиум"}</b>
                <small>{price === null ? "Тариф пока не настроен" : `${formatMoneyString(price)} / ${periodLabel}`}</small>
                {subscription?.currentPeriodEnd && <small>Период до {dateLabel(subscription.currentPeriodEnd)}</small>}
              </span>
              <span className={`status status-${statusClass(currentStatus)}`}><i />{statusLabel(currentStatus)}</span>
            </div>

            {pendingPayment && (
              <div className="demo-payment">
                <p>{subscription?.status === "PENDING" ? "Подключение" : "Продление"} · DEMO · сумма {formatMoneyString(pendingPayment.amountKopecks)} · реального списания нет</p>
                <div className="manage-buttons">
                  <button className="button" type="button" disabled={busy} onClick={() => void handlePaymentTransition("confirm")}>Симулировать успех</button>
                  <button className="cancel" type="button" disabled={busy} onClick={() => void handlePaymentTransition("fail")}>Симулировать отказ</button>
                </div>
              </div>
            )}
            {!subscription && selectedTariff && (
              <button className="button" type="button" disabled={busy || selectedTariff.priceKopecks === null} onClick={() => void handleSubscribe()}>
                {busy ? "Подождите…" : `Подключить${price ? ` за ${formatMoneyString(price)}` : ""}`}
              </button>
            )}
            {subscription?.status === "PENDING" && !pendingPayment && (
              <button className="button" type="button" disabled={busy} onClick={() => void handleCreateRenewalPayment()}>
                Создать demo-платёж
              </button>
            )}
            {subscription?.status === "ACTIVE" && (
              <div className="manage-buttons">
                <button className="button button-secondary" type="button" disabled={busy} onClick={() => void handleSubscriptionAction("pause")}>Приостановить</button>
                <button className="button button-secondary" type="button" disabled={busy || pendingPayment !== null} onClick={() => void handleCreateRenewalPayment()}>Продлить · DEMO</button>
                <button className="cancel" type="button" disabled={busy} onClick={() => void handleSubscriptionAction("cancel")}>Отменить</button>
              </div>
            )}
            {subscription?.status === "PAUSED" && (
              <div className="manage-buttons">
                <button className="button" type="button" disabled={busy} onClick={() => void handleSubscriptionAction("resume")}>Возобновить</button>
                <button className="button button-secondary" type="button" disabled={busy || pendingPayment !== null} onClick={() => void handleCreateRenewalPayment()}>Продлить · DEMO</button>
                <button className="cancel" type="button" disabled={busy} onClick={() => void handleSubscriptionAction("cancel")}>Отменить</button>
              </div>
            )}
            {subscription?.status === "PENDING" && (
              <button className="cancel" type="button" disabled={busy} onClick={() => void handleSubscriptionAction("cancel")}>Отменить подключение</button>
            )}

            <div className="available-benefits">
              <h4>Доступные бонусы</h4>
              {availableBonuses.length === 0
                ? <p>Для активации бонусов нужна действующая подписка; доступных предложений сейчас нет.</p>
                : availableBonuses.map((bonus) => (
                  <div className="commerce-bonus" key={bonus.id}>
                    <p><b>{bonus.title}</b>{bonus.demoOnly && <small className="demo-pill">DEMO</small>}</p>
                    <small>{bonus.description}</small>
                    <small>{bonus.terms}</small>
                    <button className="auth-link" type="button" disabled={busy} onClick={() => void handleBonusActivation(bonus.id)}>Активировать</button>
                  </div>
                ))}
            </div>
          </>
        )}
        {error && <p className="auth-error" role="alert">{error}</p>}
        {notice && <p className="account-notice" role="status">{notice}</p>}
        <small className="payment-note">DEMO: банковские сервисы не подключены, деньги не списываются.</small>
      </article>

      <article className="account-card history-card">
        <div className="history-heading">
          <div><small>ВАША АКТИВНОСТЬ</small><h3>История подписок и бонусов</h3></div>
          <span>Демо-платежи</span>
        </div>
        <div className="history-list">
          {activities.length === 0
            ? <p className="commerce-hint">{loading ? "Загружаем историю…" : "История появится после первых действий."}</p>
            : activities.map((activity) => (
              <div key={activity.id}>
                <i className={`history-icon ${activity.type === "Демо-платёж" ? "sand" : activity.type === "Бонус" ? "coral" : "blue"}`}>✳</i>
                <span><b>{activity.title}</b><small>{activity.type} · {activity.detail} · {dateLabel(activity.createdAt)}</small></span>
              </div>
            ))}
        </div>
        <small className="history-disclaimer">Demo-платежи не являются оплатой и не приводят к списанию денежных средств.</small>
      </article>
    </>
  );
}
