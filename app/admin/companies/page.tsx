"use client";

import { formatMoney } from "@/components/ui/utils";
import { ResourceTable, renderDate, statusBadge } from "@/components/admin/resource-table";

type CompanyRow = { id: string; legalName: string; inn: string; status: string; createdAt: string; employees?: number; subscription?: { tariff?: { name?: string } } };

export default function AdminCompaniesPage() {
  return (
    <div className="dash-page">
      <h1>Компании</h1>
      <p className="dash-page-sub">Корпоративные аккаунты и их состояние.</p>
      <div className="dash-panel">
        <ResourceTable<CompanyRow>
          endpoint="/api/admin/companies"
          collectionKey="items"
          columns={[
            { key: "legalName", label: "Название" },
            { key: "inn", label: "ИНН" },
            { key: "subscription", label: "Тариф", render: (row) => {
              const sub = (row as unknown as Record<string, unknown>).subscription;
              if (typeof sub === "object" && sub !== null) {
                const tariff = (sub as Record<string, unknown>).tariff;
                if (typeof tariff === "object" && tariff !== null) {
                  return String((tariff as Record<string, unknown>).name ?? "—");
                }
              }
              return "—";
            }},
            { key: "status", label: "Статус", render: (row) => statusBadge(row.status) },
            { key: "createdAt", label: "Создана", render: (row) => renderDate(row.createdAt) },
          ]}
          statusOptions={["ACTIVE", "SUSPENDED", "ARCHIVED"]}
          statusLabels={{ ACTIVE: "Активные", SUSPENDED: "Приостановлены", ARCHIVED: "Архив" }}
          emptyMessage="Компаний нет."
        />
      </div>
    </div>
  );
}
