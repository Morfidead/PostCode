"use client";

import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { requestData, isRecord } from "@/components/ui/api";
import { formatDate } from "@/components/ui/utils";

export interface Column<T extends Record<string, unknown>> {
  key: string;
  label: string;
  render?: (row: T) => ReactNode;
}

interface PaginationInfo {
  page: number;
  totalPages: number;
  total: number;
}

export interface ResourceTableProps<T extends Record<string, unknown>> {
  endpoint: string;
  collectionKey?: string;
  columns: Column<T>[];
  searchPlaceholder?: string;
  statusOptions?: string[];
  statusLabels?: Record<string, string>;
  searchParam?: string;
  extraQuery?: Record<string, string>;
  onRowAction?: (row: T, action: string) => void;
  rowActions?: { id: string; label: string; confirm?: boolean }[];
  emptyMessage?: string;
  transformItem?: (item: unknown) => T | null;
}

export function ResourceTable<T extends Record<string, unknown>>({
  endpoint,
  collectionKey = "items",
  columns,
  searchPlaceholder = "Поиск…",
  statusOptions,
  statusLabels,
  extraQuery,
  rowActions,
  onRowAction,
  emptyMessage = "Записей нет.",
  transformItem,
}: ResourceTableProps<T>) {
  const [items, setItems] = useState<T[]>([]);
  const [pagination, setPagination] = useState<PaginationInfo | null>(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [status, setStatus] = useState("");
  const [sortBy, setSortBy] = useState("createdAt");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [path, existing = ""] = endpoint.split("?");
      const params = new URLSearchParams(existing);
      for (const [key, value] of Object.entries(extraQuery ?? {})) params.set(key, value);
      params.set("page", String(page));
      params.set("pageSize", "10");
      params.set("direction", "desc");
      params.set("sortBy", sortBy);
      if (appliedSearch) params.set("q", appliedSearch);
      if (status) params.set("status", status);
      const data = await requestData<Record<string, unknown>>(`${path}?${params.toString()}`);
      const raw = Array.isArray(data[collectionKey]) ? (data[collectionKey] as unknown[]) : [];
      const parsed = transformItem
        ? raw.map(transformItem).filter((item): item is T => item !== null)
        : (raw.filter(isRecord) as T[]);
      setItems(parsed);
      const p = isRecord(data.pagination) ? data.pagination : null;
      setPagination(
        p && typeof p.page === "number" && typeof p.totalPages === "number" && typeof p.total === "number"
          ? { page: p.page, totalPages: p.totalPages, total: p.total }
          : null,
      );
    } catch (e) {
      setItems([]);
      setPagination(null);
      setError(e instanceof Error ? e.message : "Не удалось загрузить данные.");
    } finally {
      setLoading(false);
    }
  }, [endpoint, collectionKey, page, sortBy, appliedSearch, status, extraQuery, transformItem]);

  useEffect(() => {
    void load();
  }, [load]);

  function submitSearch(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPage(1);
    setAppliedSearch(search.trim());
  }

  return (
    <div>
      {/* Controls */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginBottom: 18 }}>
        <form onSubmit={submitSearch} style={{ display: "flex", gap: 8, flex: 1, minWidth: 200 }}>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={searchPlaceholder}
            maxLength={100}
            style={{ flex: 1, minHeight: 38, padding: "8px 12px", border: "1px solid #e1e4e3", borderRadius: 8, background: "white", fontSize: 13 }}
          />
          <button className="dash-btn dash-btn--secondary" type="submit" style={{ minHeight: 38 }}>Найти</button>
        </form>
        {statusOptions && (
          <select
            value={status}
            onChange={(e) => { setStatus(e.target.value); setPage(1); }}
            style={{ minHeight: 38, padding: "8px 12px", border: "1px solid #e1e4e3", borderRadius: 8, background: "white", fontSize: 13 }}
          >
            <option value="">Все статусы</option>
            {statusOptions.map((s) => <option key={s} value={s}>{statusLabels?.[s] ?? s}</option>)}
          </select>
        )}
      </div>

      {error && <p className="dash-error" role="alert" style={{ marginBottom: 14 }}>{error}</p>}
      {loading ? (
        <div className="dash-loading">Загружаем…</div>
      ) : items.length === 0 ? (
        <div className="dash-empty">{emptyMessage}</div>
      ) : (
        <div className="dash-table-wrap">
          <table className="dash-table">
            <thead>
              <tr>
                {columns.map((c) => <th key={c.key}>{c.label}</th>)}
                {rowActions && rowActions.length > 0 && <th>Действия</th>}
              </tr>
            </thead>
            <tbody>
              {items.map((row, i) => (
                <tr key={String(row.id ?? i)}>
                  {columns.map((c) => (
                    <td key={c.key}>{c.render ? c.render(row) : String(row[c.key] ?? "—")}</td>
                  ))}
                  {rowActions && rowActions.length > 0 && (
                    <td>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        {rowActions.map((action) => (
                          <button
                            key={action.id}
                            className="dash-btn dash-btn--secondary"
                            style={{ minHeight: 28, padding: "0 10px", fontSize: 10 }}
                            onClick={() => onRowAction?.(row, action.id)}
                            type="button"
                          >
                            {action.label}
                          </button>
                        ))}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pagination && (
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 10, marginTop: 16, fontSize: 12, color: "#747884" }}>
          <span>{pagination.total} записей · стр. {pagination.page} из {pagination.totalPages}</span>
          <div style={{ display: "flex", gap: 8 }}>
            <button className="dash-btn dash-btn--secondary" style={{ minHeight: 34 }} disabled={page <= 1 || loading} onClick={() => setPage((p) => Math.max(1, p - 1))} type="button">← Назад</button>
            <button className="dash-btn dash-btn--secondary" style={{ minHeight: 34 }} disabled={page >= pagination.totalPages || loading} onClick={() => setPage((p) => p + 1)} type="button">Далее →</button>
          </div>
        </div>
      )}
    </div>
  );
}

/* Field render helpers */
export function renderDate(value: unknown): ReactNode {
  return formatDate(typeof value === "string" ? value : null);
}

export function statusBadge(status: unknown): ReactNode {
  const s = typeof status === "string" ? status : "";
  const cls = s === "ACTIVE" || s === "SUCCEEDED" ? "is-active" : s === "PAUSED" || s === "PENDING" ? "is-pending" : s === "SUSPENDED" || s === "FAILED" ? "is-failed" : "";
  const labels: Record<string, string> = {
    ACTIVE: "Активен", SUSPENDED: "Заблокирован", PENDING: "Ожидает", SUCCEEDED: "Успешно", FAILED: "Ошибка",
    PAUSED: "Пауза", CANCELLED: "Отменена", EXPIRED: "Истекла", NEW: "Новая", IN_PROGRESS: "В работе",
    CONTACTED: "Связались", CLOSED: "Закрыта", DRAFT: "Черновик", ISSUED: "Выставлен", PAID: "Оплачен",
    OVERDUE: "Просрочен", PAID_DEMO: "Оплачен (demo)", ARCHIVED: "В архиве",
  };
  return (
    <span className={`dash-badge-status ${cls}`}>
      <i />
      {labels[s] ?? s}
    </span>
  );
}
