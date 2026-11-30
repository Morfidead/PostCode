"use client";

import { useCallback, useEffect, useState } from "react";
import { requestData, isRecord } from "@/components/ui/api";
import { formatMoney } from "@/components/ui/utils";

type AnalyticsData = Record<string, unknown>;

const SECTIONS = [
  { id: "overview", label: "Обзор", endpoint: "/api/admin/analytics" },
  { id: "finance", label: "Финансы", endpoint: "/api/admin/analytics/finance" },
  { id: "subscriptions", label: "Подписки", endpoint: "/api/admin/analytics/subscriptions" },
  { id: "companies", label: "Компании", endpoint: "/api/admin/analytics/companies" },
];

function MetricCard({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="dash-card" style={{ borderLeft: "3px solid #1928dc" }}>
      <small>{label}</small>
      <b>{value}</b>
      {sub && <span>{sub}</span>}
    </div>
  );
}

function renderValue(key: string, value: unknown): string {
  if (typeof value === "number") {
    if (key.toLowerCase().includes("kopeck") || key.toLowerCase().includes("revenue") || key.toLowerCase().includes("amount")) {
      return formatMoney(Math.round(value));
    }
    return value.toLocaleString("ru-RU");
  }
  if (typeof value === "string") {
    if (/^\d+$/.test(value) && (key.toLowerCase().includes("kopeck") || key.toLowerCase().includes("revenue"))) {
      return formatMoney(value);
    }
    return value;
  }
  return "—";
}

function FlatMetrics({ data }: { data: Record<string, unknown> }) {
  const entries: { label: string; value: string; group?: string }[] = [];

  function walk(obj: Record<string, unknown>, prefix = "") {
    for (const [key, value] of Object.entries(obj)) {
      if (isRecord(value)) {
        walk(value, prefix ? `${prefix} → ${key}` : key);
      } else if (typeof value === "number" || typeof value === "string") {
        entries.push({ label: prefix ? `${prefix} → ${key}` : key, value: renderValue(key, value), group: prefix });
      }
    }
  }

  walk(data);

  if (entries.length === 0) return <p className="dash-hint">Нет числовых метрик.</p>;

  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 12 }}>
      {entries.map((e) => (
        <MetricCard key={e.label} label={e.label} value={e.value} />
      ))}
    </div>
  );
}

export default function AdminAnalyticsPage() {
  const [activeSection, setActiveSection] = useState("overview");
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const section = SECTIONS.find((s) => s.id === activeSection) ?? SECTIONS[0];

  const load = useCallback(async () => {
    setLoading(true); setError(""); setData(null);
    try {
      const response = await requestData<Record<string, unknown>>(section.endpoint);
      // Pick the first record-like key as data
      const dataKey = Object.keys(response).find((k) => isRecord(response[k]));
      setData(dataKey ? (response[dataKey] as AnalyticsData) : (response as AnalyticsData));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка загрузки.");
    } finally {
      setLoading(false);
    }
  }, [section.endpoint]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="dash-page">
      <h1>Аналитика</h1>
      <p className="dash-page-sub">Статистика и метрики по сервису.</p>

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 24 }}>
        {SECTIONS.map((s) => (
          <button
            key={s.id}
            className={`dash-btn ${activeSection === s.id ? "" : "dash-btn--secondary"}`}
            onClick={() => setActiveSection(s.id)}
            type="button"
          >
            {s.label}
          </button>
        ))}
      </div>

      {error && <p className="dash-error" role="alert" style={{ marginBottom: 14 }}>{error}</p>}

      {loading ? (
        <div className="dash-loading">Загружаем аналитику…</div>
      ) : data ? (
        <div className="dash-panel">
          <h2>{section.label}</h2>
          <FlatMetrics data={data} />
        </div>
      ) : null}
    </div>
  );
}
