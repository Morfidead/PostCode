"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminResourceBrowser } from "./admin-resource-browser";

type LeadStatus = "NEW" | "IN_PROGRESS" | "CONTACTED" | "CLOSED";

interface DashboardData {
  registrations: number;
  activeUsers: { dau: number; mau: number };
  activeSubscriptions: { personal: number; corporate: number; personalDemo: number; corporateDemo: number };
  finance: { actualRevenueKopecks: string; demoPaymentAmountKopecks: string };
  companies: { activeCompanies: number };
}

interface Lead {
  id: string;
  name: string;
  contact: string;
  source: string;
  status: LeadStatus;
  createdAt: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parseDashboard(value: unknown): DashboardData | null {
  if (!isRecord(value)) return null;
  const activeUsers = value.activeUsers;
  const activeSubscriptions = value.activeSubscriptions;
  const finance = value.finance;
  const companies = value.companies;
  if (
    typeof value.registrations !== "number" ||
    !isRecord(activeUsers) ||
    typeof activeUsers.dau !== "number" ||
    typeof activeUsers.mau !== "number" ||
    !isRecord(activeSubscriptions) ||
    typeof activeSubscriptions.personal !== "number" ||
    typeof activeSubscriptions.corporate !== "number" ||
    typeof activeSubscriptions.personalDemo !== "number" ||
    typeof activeSubscriptions.corporateDemo !== "number" ||
    !isRecord(finance) ||
    typeof finance.actualRevenueKopecks !== "string" ||
    typeof finance.demoPaymentAmountKopecks !== "string" ||
    !isRecord(companies) ||
    typeof companies.activeCompanies !== "number"
  ) return null;
  return {
    registrations: value.registrations,
    activeUsers: { dau: activeUsers.dau, mau: activeUsers.mau },
    activeSubscriptions: {
      personal: activeSubscriptions.personal,
      corporate: activeSubscriptions.corporate,
      personalDemo: activeSubscriptions.personalDemo,
      corporateDemo: activeSubscriptions.corporateDemo,
    },
    finance: {
      actualRevenueKopecks: finance.actualRevenueKopecks,
      demoPaymentAmountKopecks: finance.demoPaymentAmountKopecks,
    },
    companies: { activeCompanies: companies.activeCompanies },
  };
}

function parseLeads(value: unknown): Lead[] | null {
  if (!Array.isArray(value)) return null;
  const leads: Lead[] = [];
  for (const item of value) {
    if (
      !isRecord(item) ||
      typeof item.id !== "string" ||
      typeof item.name !== "string" ||
      typeof item.contact !== "string" ||
      typeof item.source !== "string" ||
      typeof item.createdAt !== "string" ||
      (item.status !== "NEW" && item.status !== "IN_PROGRESS" && item.status !== "CONTACTED" && item.status !== "CLOSED")
    ) return null;
    leads.push({
      id: item.id,
      name: item.name,
      contact: item.contact,
      source: item.source,
      status: item.status,
      createdAt: item.createdAt,
    });
  }
  return leads;
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    throw new Error("Сервер вернул некорректный ответ.");
  }
}

function errorMessage(payload: unknown): string {
  return isRecord(payload) && isRecord(payload.error) && typeof payload.error.message === "string"
    ? payload.error.message
    : "Не удалось загрузить административные данные.";
}

function money(kopecks: string): string {
  if (!/^-?\d+$/.test(kopecks)) return "—";
  const amount = BigInt(kopecks);
  const rubles = new Intl.NumberFormat("ru-RU").format(amount / 100n);
  const cents = String(amount % 100n).padStart(2, "0");
  return `${rubles},${cents} ₽`;
}

export function AdminDashboard() {
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [dashboardResponse, leadsResponse] = await Promise.all([
        fetch("/api/admin/dashboard", { credentials: "same-origin", cache: "no-store" }),
        fetch("/api/admin/leads?pageSize=10", { credentials: "same-origin", cache: "no-store" }),
      ]);
      const [dashboardPayload, leadsPayload] = await Promise.all([
        readJson(dashboardResponse),
        readJson(leadsResponse),
      ]);
      if (!dashboardResponse.ok) throw new Error(errorMessage(dashboardPayload));
      if (!leadsResponse.ok) throw new Error(errorMessage(leadsPayload));
      const dashboardData = isRecord(dashboardPayload) && isRecord(dashboardPayload.data)
        ? parseDashboard(isRecord(dashboardPayload.data.dashboard) ? dashboardPayload.data.dashboard.analytics : null)
        : null;
      const leadData = isRecord(leadsPayload) && isRecord(leadsPayload.data)
        ? parseLeads(leadsPayload.data.leads)
        : null;
      if (!dashboardData || !leadData) throw new Error("Сервер вернул данные неожиданного формата.");
      setDashboard(dashboardData);
      setLeads(leadData);
    } catch (requestError) {
      setDashboard(null);
      setLeads([]);
      setError(requestError instanceof Error ? requestError.message : "Не удалось загрузить данные.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function changeStatus(id: string, status: LeadStatus) {
    setError("");
    try {
      const response = await fetch(`/api/admin/leads/${id}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const payload = await readJson(response);
      if (!response.ok) throw new Error(errorMessage(payload));
      setLeads((current) => current.map((lead) => lead.id === id ? { ...lead, status } : lead));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Не удалось изменить статус заявки.");
    }
  }

  return (
    <main className="mx-auto min-h-screen max-w-6xl space-y-8 px-5 py-10 text-zinc-900">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-widest text-blue-700">PostCode · ADMIN</p>
          <h1 className="mt-2 text-3xl font-semibold">Административная панель</h1>
          <p className="mt-2 text-zinc-600">Данные загружаются из административного API. Demo-значения не считаются выручкой.</p>
        </div>
        <div className="flex gap-3 flex-wrap">
          <a className="rounded-full border border-zinc-300 px-4 py-2 text-sm font-medium hover:bg-zinc-50" href="/admin/users">Пользователи</a>
          <a className="rounded-full border border-zinc-300 px-4 py-2 text-sm font-medium hover:bg-zinc-50" href="/admin/subscriptions">Подписки</a>
          <a className="rounded-full border border-zinc-300 px-4 py-2 text-sm font-medium hover:bg-zinc-50" href="/admin/tariffs">Тарифы</a>
          <a className="rounded-full border border-zinc-300 px-4 py-2 text-sm font-medium hover:bg-zinc-50" href="/premium">На сайт</a>
        </div>
      </header>

      {error && <p className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-800" role="alert">{error}</p>}

      {loading ? (
        <p aria-live="polite">Загрузка данных…</p>
      ) : dashboard ? (
        <>
          <section aria-label="Основные показатели" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Metric label="DAU / MAU" value={`${dashboard.activeUsers.dau} / ${dashboard.activeUsers.mau}`} />
            <Metric label="Регистрации за период" value={dashboard.registrations.toLocaleString("ru-RU")} />
            <Metric label="Активные подписки" value={`${dashboard.activeSubscriptions.personal} личных · ${dashboard.activeSubscriptions.corporate} корпоративных`} note={`${dashboard.activeSubscriptions.personalDemo + dashboard.activeSubscriptions.corporateDemo} демонстрационных`} />
            <Metric label="Реальные поступления за период" value={money(dashboard.finance.actualRevenueKopecks)} note={`Демо-платежи отдельно: ${money(dashboard.finance.demoPaymentAmountKopecks)}`} />
          </section>
          <p className="text-sm text-zinc-600">Активных компаний: {dashboard.companies.activeCompanies}. Конверсия посетителей, CAC и LTV показываются только при наличии данных.</p>

          <AdminResourceBrowser />

          <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-semibold">Заявки</h2>
                <p className="text-sm text-zinc-600">Последние 10 заявок</p>
              </div>
              <button className="rounded-full border border-zinc-300 px-4 py-2 text-sm" onClick={() => void load()} type="button">Обновить</button>
            </div>
            {leads.length === 0 ? <p className="text-zinc-600">Заявок пока нет.</p> : (
              <div className="space-y-3">
                {leads.map((lead) => (
                  <article className="flex flex-wrap items-center justify-between gap-4 border-t border-zinc-100 pt-4" key={lead.id}>
                    <div>
                      <p className="font-medium">{lead.name}</p>
                      <p className="text-sm text-zinc-600">{lead.contact} · {lead.source}</p>
                    </div>
                    <select
                      aria-label={`Статус заявки ${lead.name}`}
                      className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                      onChange={(event) => void changeStatus(lead.id, event.target.value as LeadStatus)}
                      value={lead.status}
                    >
                      <option value="NEW">Новая</option>
                      <option value="IN_PROGRESS">В работе</option>
                      <option value="CONTACTED">Связались</option>
                      <option value="CLOSED">Закрыта</option>
                    </select>
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      ) : (
        <section className="rounded-2xl border border-zinc-200 bg-white p-6">
          <h2 className="text-xl font-semibold">Доступ администратора</h2>
          <p className="mt-2 text-zinc-600">Для просмотра панели войдите в аккаунт с глобальной ролью ADMIN.</p>
          <a className="mt-4 inline-block text-blue-700 underline" href="/auth">Перейти ко входу</a>
        </section>
      )}
    </main>
  );
}

function Metric({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <article className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
      <p className="text-sm text-zinc-600">{label}</p>
      <p className="mt-2 text-2xl font-semibold">{value}</p>
      {note && <p className="mt-1 text-xs text-zinc-500">{note}</p>}
    </article>
  );
}
