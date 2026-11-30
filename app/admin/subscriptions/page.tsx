"use client";

import { useState } from "react";
import { formatDate, formatMoney } from "@/components/ui/utils";
import { ResourceTable, renderDate, statusBadge } from "@/components/admin/resource-table";

type SubRow = { id: string; userId?: string; companyId?: string; status: string; priceKopecks: string; tariffName: string; currentPeriodEnd: string | null; createdAt: string };

type Scope = "personal" | "company";

export default function AdminSubscriptionsPage() {
  const [scope, setScope] = useState<Scope>("personal");

  return (
    <div className="dash-page">
      <h1>Подписки</h1>
      <p className="dash-page-sub">Личные и корпоративные подписки пользователей.</p>

      <div style={{ display: "flex", gap: 10, marginBottom: 20 }}>
        <button className={`dash-btn ${scope === "personal" ? "" : "dash-btn--secondary"}`} onClick={() => setScope("personal")} type="button">Личные</button>
        <button className={`dash-btn ${scope === "company" ? "" : "dash-btn--secondary"}`} onClick={() => setScope("company")} type="button">Корпоративные</button>
      </div>

      <div className="dash-panel">
        <ResourceTable<SubRow>
          key={scope}
          endpoint={`/api/admin/subscriptions?scope=${scope}`}
          collectionKey="items"
          columns={[
            { key: "tariffName", label: "Тариф", render: (row) => {
              const tariff = (row as unknown as Record<string, unknown>).tariff;
              return typeof tariff === "object" && tariff !== null ? String((tariff as Record<string, unknown>).name ?? "—") : "—";
            }},
            { key: "priceKopecks", label: "Стоимость", render: (row) => formatMoney(row.priceKopecks) },
            { key: "status", label: "Статус", render: (row) => statusBadge(row.status) },
            { key: "currentPeriodEnd", label: "Период до", render: (row) => renderDate(row.currentPeriodEnd) },
            { key: "createdAt", label: "Создана", render: (row) => renderDate(row.createdAt) },
          ]}
          statusOptions={["PENDING", "ACTIVE", "PAUSED", "CANCELLED", "EXPIRED"]}
          statusLabels={{ PENDING: "Ожидает", ACTIVE: "Активные", PAUSED: "Пауза", CANCELLED: "Отменённые", EXPIRED: "Истекшие" }}
          emptyMessage="Подписок нет."
        />
      </div>
    </div>
  );
}
