"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

type JsonRecord = Record<string, unknown>;

interface Resource {
  id: string;
  title: string;
  endpoint: string;
  collection?: string;
  report?: string;
  sortOptions?: string[];
  statuses?: string[];
  toggleEndpoint?: string;
  detailEndpoint?: string;
}

const RESOURCES: Resource[] = [
  { id: "users", title: "Пользователи", endpoint: "/api/admin/users", sortOptions: ["createdAt", "email", "fullName"], statuses: ["ACTIVE", "SUSPENDED"], detailEndpoint: "/api/admin/users" },
  { id: "companies", title: "Компании", endpoint: "/api/admin/companies", sortOptions: ["createdAt", "legalName"], statuses: ["ACTIVE", "SUSPENDED", "ARCHIVED"], detailEndpoint: "/api/admin/companies" },
  { id: "personal-subscriptions", title: "Личные подписки", endpoint: "/api/admin/subscriptions?scope=personal", sortOptions: ["createdAt", "currentPeriodEnd"], statuses: ["PENDING", "ACTIVE", "PAUSED", "CANCELLED", "EXPIRED"] },
  { id: "company-subscriptions", title: "Корпоративные подписки", endpoint: "/api/admin/subscriptions?scope=company", sortOptions: ["createdAt", "currentPeriodEnd"], statuses: ["PENDING", "ACTIVE", "PAUSED", "CANCELLED", "EXPIRED"] },
  { id: "payments", title: "Платежи · DEMO отдельно", endpoint: "/api/admin/payments", sortOptions: ["createdAt", "completedAt", "amountKopecks"], statuses: ["PENDING", "SUCCEEDED", "FAILED"] },
  { id: "invoices", title: "Счета", endpoint: "/api/admin/invoices", sortOptions: ["createdAt", "dueAt", "amountKopecks"], statuses: ["DRAFT", "ISSUED", "PAID", "OVERDUE", "PAID_DEMO", "CANCELLED"] },
  { id: "tariffs", title: "Личные тарифы", endpoint: "/api/admin/tariffs", collection: "tariffs", toggleEndpoint: "/api/admin/tariffs" },
  { id: "company-tariffs", title: "Корпоративные тарифы", endpoint: "/api/admin/company-tariffs", collection: "tariffs", toggleEndpoint: "/api/admin/company-tariffs" },
  { id: "bonuses", title: "Бонусы", endpoint: "/api/admin/bonuses", collection: "bonuses", toggleEndpoint: "/api/admin/bonuses" },
  { id: "analytics", title: "Аналитика", endpoint: "/api/admin/analytics", report: "analytics" },
  { id: "finance-analytics", title: "Финансовая аналитика", endpoint: "/api/admin/analytics/finance", report: "finance" },
  { id: "subscription-analytics", title: "Аналитика подписок", endpoint: "/api/admin/analytics/subscriptions", report: "subscriptions" },
  { id: "company-analytics", title: "Аналитика компаний", endpoint: "/api/admin/analytics/companies", report: "companies" },
];

const COMPANY_LIMIT_METRICS = [
  { metric: "SHIPMENTS", title: "Отправления" },
  { metric: "PARCELS", title: "Получения" },
  { metric: "ADDITIONAL_SERVICES", title: "Дополнительные услуги" },
  { metric: "EMPLOYEES", title: "Сотрудники" },
] as const;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isString(value: unknown): value is string {
  return typeof value === "string";
}

function display(value: unknown): string {
  return JSON.stringify(value, null, 2);
}

async function responseData(response: Response): Promise<JsonRecord> {
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error("Сервер вернул некорректный ответ.");
  }
  if (!response.ok) {
    const body = isRecord(payload) && isRecord(payload.error) ? payload.error : null;
    throw new Error(isString(body?.message) ? body.message : "Не удалось загрузить административные данные.");
  }
  if (!isRecord(payload) || !isRecord(payload.data)) {
    throw new Error("Сервер вернул данные неожиданного формата.");
  }
  return payload.data;
}

function queryEndpoint(resource: Resource, page: number, pageSize: number, search: string, sortBy: string, status: string): string {
  const [path, existingQuery = ""] = resource.endpoint.split("?");
  const params = new URLSearchParams(existingQuery);
  if (resource.sortOptions) {
    params.set("page", String(page));
    params.set("pageSize", String(pageSize));
    params.set("direction", "desc");
    params.set("sortBy", sortBy);
    if (search) params.set("q", search);
    if (status) params.set("status", status);
  }
  const serialized = params.toString();
  return serialized ? `${path}?${serialized}` : path;
}

export function AdminResourceBrowser() {
  const [resourceId, setResourceId] = useState(RESOURCES[0].id);
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [sortBy, setSortBy] = useState(RESOURCES[0].sortOptions?.[0] ?? "createdAt");
  const [status, setStatus] = useState("");
  const [items, setItems] = useState<unknown[]>([]);
  const [report, setReport] = useState<unknown>(null);
  const [pagination, setPagination] = useState<{ page: number; totalPages: number; total: number } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [detail, setDetail] = useState<unknown>(null);
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});

  const resource = RESOURCES.find((item) => item.id === resourceId) ?? RESOURCES[0];

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    setDetail(null);
    try {
      const response = await fetch(queryEndpoint(resource, page, 10, appliedSearch, sortBy, status), {
        credentials: "same-origin",
        cache: "no-store",
      });
      const data = await responseData(response);
      if (resource.report) {
        if (!(resource.report in data)) throw new Error("Сервер не вернул отчёт.");
        setReport(data[resource.report]);
        setItems([]);
        setPagination(null);
      } else {
        const collection = resource.collection ? data[resource.collection] : data.items;
        if (!Array.isArray(collection)) throw new Error("Сервер не вернул список записей.");
        const visibleItems = resource.sortOptions || !appliedSearch
          ? collection
          : collection.filter((item) => JSON.stringify(item).toLocaleLowerCase().includes(appliedSearch.toLocaleLowerCase()));
        setItems(visibleItems);
        setReport(null);
        const pageInfo = isRecord(data.pagination) ? data.pagination : null;
        setPagination(
          pageInfo &&
          typeof pageInfo.page === "number" &&
          typeof pageInfo.totalPages === "number" &&
          typeof pageInfo.total === "number"
            ? { page: pageInfo.page, totalPages: pageInfo.totalPages, total: pageInfo.total }
            : null,
        );
      }
    } catch (loadError) {
      setItems([]);
      setReport(null);
      setPagination(null);
      setError(loadError instanceof Error ? loadError.message : "Не удалось загрузить данные.");
    } finally {
      setLoading(false);
    }
  }, [appliedSearch, page, resource, sortBy, status]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    setAppliedSearch(search.trim());
  }

  async function toggleActive(record: unknown) {
    if (
      !resource.toggleEndpoint ||
      !isRecord(record) ||
      !isString(record.id) ||
      typeof record.active !== "boolean"
    ) return;
    setError("");
    try {
      const response = await fetch(`${resource.toggleEndpoint}/${encodeURIComponent(record.id)}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: !record.active }),
      });
      await responseData(response);
      await load();
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : "Не удалось изменить состояние записи.");
    }
  }

  async function updateTariffPrice(event: FormEvent<HTMLFormElement>, record: unknown) {
    event.preventDefault();
    if (
      !resource.toggleEndpoint ||
      !isRecord(record) ||
      !isString(record.id)
    ) return;
    const formData = new FormData(event.currentTarget);
    const price = String(formData.get("priceKopecks") ?? "").trim();
    if (price && !/^\d{1,19}$/.test(price)) {
      setError("Цена должна быть целым числом копеек.");
      return;
    }
    setError("");
    try {
      const response = await fetch(`${resource.toggleEndpoint}/${encodeURIComponent(record.id)}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ priceKopecks: price || null }),
      });
      await responseData(response);
      await load();
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : "Не удалось изменить цену тарифа.");
    }
  }

  async function updateCompanyLimits(event: FormEvent<HTMLFormElement>, record: unknown) {
    event.preventDefault();
    if (!isRecord(record) || !isString(record.id)) return;
    const formData = new FormData(event.currentTarget);
    const limits = COMPANY_LIMIT_METRICS.map(({ metric }) => {
      const maxUnits = String(formData.get(`max-${metric}`) ?? "").trim();
      return {
        metric,
        policy: String(formData.get(`policy-${metric}`) ?? "HARD"),
        maxUnits: maxUnits || null,
      };
    });
    if (limits.some((limit) => limit.maxUnits !== null && !/^\d{1,19}$/.test(limit.maxUnits))) {
      setError("Лимиты должны быть целыми неотрицательными числами.");
      return;
    }
    setError("");
    try {
      const response = await fetch(`/api/admin/company-tariffs/${encodeURIComponent(record.id)}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ limits }),
      });
      await responseData(response);
      await load();
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : "Не удалось изменить лимиты тарифа.");
    }
  }

  async function loadDetail(record: unknown) {
    if (!resource.detailEndpoint || !isRecord(record) || !isString(record.id)) return;
    setError("");
    try {
      const response = await fetch(`${resource.detailEndpoint}/${encodeURIComponent(record.id)}`, {
        credentials: "same-origin",
        cache: "no-store",
      });
      const data = await responseData(response);
      setDetail(data.user ?? data.company ?? data);
    } catch (detailError) {
      setError(detailError instanceof Error ? detailError.message : "Не удалось загрузить подробности.");
    }
  }

  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
      <div className="mb-5">
        <h2 className="text-xl font-semibold">Данные и управление</h2>
        <p className="text-sm text-zinc-600">Списки, отчёты и состояние тарифов/бонусов загружаются из административных API.</p>
      </div>
      <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <label className="grid gap-1 text-sm">
          Раздел
          <select
            className="rounded-lg border border-zinc-300 bg-white px-3 py-2"
            value={resourceId}
            onChange={(event) => {
              const next = RESOURCES.find((item) => item.id === event.target.value);
              setResourceId(event.target.value);
              setPage(1);
              setAppliedSearch("");
              setSearch("");
              setSortBy(next?.sortOptions?.[0] ?? "createdAt");
              setStatus("");
            }}
          >
            {RESOURCES.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
          </select>
        </label>
        <form className="flex items-end gap-2" onSubmit={submitSearch}>
          <label className="grid flex-1 gap-1 text-sm">
            Поиск
            <input
              className="min-w-0 rounded-lg border border-zinc-300 px-3 py-2"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              maxLength={100}
            />
          </label>
          <button className="rounded-full border border-zinc-300 px-4 py-2 text-sm" type="submit">Найти</button>
        </form>
      </div>
      {resource.sortOptions && (
        <label className="mt-3 inline-grid gap-1 text-sm">
          Сортировка
          <select
            className="rounded-lg border border-zinc-300 bg-white px-3 py-2"
            value={sortBy}
            onChange={(event) => { setSortBy(event.target.value); setPage(1); }}
          >
            {resource.sortOptions.map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
        </label>
      )}
      {resource.statuses && (
        <label className="mt-3 inline-grid gap-1 text-sm">
          Статус
          <select
            className="rounded-lg border border-zinc-300 bg-white px-3 py-2"
            value={status}
            onChange={(event) => { setStatus(event.target.value); setPage(1); }}
          >
            <option value="">Все</option>
            {resource.statuses.map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
        </label>
      )}
      {error && <p className="mt-4 text-sm text-red-700" role="alert">{error}</p>}
      {loading ? <p className="mt-4 text-sm" role="status">Загружаем…</p> : (
        resource.report ? (
          <pre className="mt-4 max-h-[34rem] overflow-auto rounded-xl bg-zinc-50 p-4 text-xs">{display(report)}</pre>
        ) : (
          <div className="mt-4 space-y-3">
            {items.length === 0 ? <p className="text-sm text-zinc-600">Записей нет.</p> : items.map((item, index) => {
              const record = isRecord(item) ? item : null;
              const recordId = isString(record?.id) ? record.id : null;
              const limitRows: unknown[] = record && Array.isArray(record.limits) ? record.limits : [];
              return (
                <article className="flex flex-wrap items-start justify-between gap-3 border-t border-zinc-100 pt-3" key={recordId ?? index}>
                  <pre className="max-h-48 min-w-0 flex-1 overflow-auto rounded-lg bg-zinc-50 p-3 text-xs">{display(item)}</pre>
                  <div className="flex gap-2">
                    {resource.detailEndpoint && <button className="rounded-full border border-zinc-300 px-3 py-2 text-xs" type="button" onClick={() => void loadDetail(item)}>Подробно</button>}
                    {resource.toggleEndpoint && typeof record?.active === "boolean" && (
                      <button
                        className="rounded-full border border-zinc-300 px-3 py-2 text-xs disabled:opacity-50"
                        type="button"
                        disabled={!record.active && record.priceKopecks === null}
                        title={!record.active && record.priceKopecks === null ? "Перед активацией укажите цену в копейках." : undefined}
                        onClick={() => void toggleActive(item)}
                      >
                        {record.active ? "Отключить" : "Включить"}
                      </button>
                    )}
                  </div>
                  {resource.toggleEndpoint && (resource.id === "tariffs" || resource.id === "company-tariffs") && record && recordId && (
                    <form className="flex w-full flex-wrap items-end gap-2" onSubmit={(event) => void updateTariffPrice(event, record)}>
                      <label className="grid gap-1 text-xs">
                        Цена, копейки
                        <input
                          className="w-44 rounded-lg border border-zinc-300 px-3 py-2"
                          name="priceKopecks"
                          inputMode="numeric"
                          pattern="[0-9]{1,19}"
                          value={priceDrafts[recordId] ?? (isString(record.priceKopecks) ? record.priceKopecks : "")}
                          onChange={(event) => setPriceDrafts((current) => ({ ...current, [recordId]: event.target.value }))}
                        />
                      </label>
                      <button className="rounded-full border border-zinc-300 px-3 py-2 text-xs" type="submit">Сохранить цену</button>
                    </form>
                  )}
                  {resource.id === "company-tariffs" && record && (
                    <form className="grid w-full gap-3 rounded-lg bg-zinc-50 p-3 sm:grid-cols-2" key={`${recordId}-${isString(record.updatedAt) ? record.updatedAt : ""}`} onSubmit={(event) => void updateCompanyLimits(event, record)}>
                      {COMPANY_LIMIT_METRICS.map(({ metric, title }) => {
                        const limit = limitRows.find((item) => isRecord(item) && item.metric === metric);
                        return (
                          <div className="grid gap-1" key={metric}>
                            <span className="text-xs font-medium">{title}</span>
                            <input
                              className="rounded-lg border border-zinc-300 px-3 py-2 text-xs"
                              name={`max-${metric}`}
                              inputMode="numeric"
                              pattern="[0-9]{1,19}"
                              aria-label={`${title}: максимальное количество`}
                              placeholder="Без ограничения"
                              defaultValue={isRecord(limit) && isString(limit.maxUnits) ? limit.maxUnits : ""}
                            />
                            <select
                              className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs"
                              name={`policy-${metric}`}
                              aria-label={`${title}: политика превышения`}
                              defaultValue={isRecord(limit) && limit.policy === "WARN" ? "WARN" : "HARD"}
                            >
                              <option value="HARD">Жёсткий лимит</option>
                              <option value="WARN">Предупреждение</option>
                            </select>
                          </div>
                        );
                      })}
                      <button className="w-fit rounded-full border border-zinc-300 px-3 py-2 text-xs" type="submit">Сохранить лимиты</button>
                    </form>
                  )}
                </article>
              );
            })}
          </div>
        )
      )}
      {pagination && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-zinc-600">
          <span>{pagination.total} записей · страница {pagination.page} из {pagination.totalPages}</span>
          <div className="flex gap-2">
            <button className="rounded-full border border-zinc-300 px-4 py-2 disabled:opacity-50" type="button" disabled={page <= 1 || loading} onClick={() => setPage((value) => Math.max(1, value - 1))}>Назад</button>
            <button className="rounded-full border border-zinc-300 px-4 py-2 disabled:opacity-50" type="button" disabled={!pagination.totalPages || page >= pagination.totalPages || loading} onClick={() => setPage((value) => value + 1)}>Далее</button>
          </div>
        </div>
      )}
      {detail !== null && (
        <details className="mt-4" open>
          <summary className="cursor-pointer text-sm font-medium">Подробная информация</summary>
          <pre className="mt-2 max-h-[34rem] overflow-auto rounded-xl bg-zinc-50 p-4 text-xs">{display(detail)}</pre>
        </details>
      )}
    </section>
  );
}
