"use client";

import { formatMoney } from "@/components/ui/utils";
import { ResourceTable, renderDate, statusBadge } from "@/components/admin/resource-table";

type PaymentRow = { id: string; userId: string; status: string; amountKopecks: string; demo: boolean; createdAt: string };

export default function AdminPaymentsPage() {
  return (
    <div className="dash-page">
      <h1>Платежи</h1>
      <p className="dash-page-sub">История всех операций. Demo-платежи отмечены отдельно.</p>
      <div className="dash-panel">
        <ResourceTable<PaymentRow>
          endpoint="/api/admin/payments"
          collectionKey="items"
          columns={[
            { key: "createdAt", label: "Дата", render: (row) => renderDate(row.createdAt) },
            {
              key: "amount", label: "Сумма",
              render: (row) => formatMoney(row.amountKopecks),
            },
            {
              key: "demo", label: "Тип",
              render: (row) => (
                <span style={{ padding: "3px 8px", borderRadius: 20, background: row.demo ? "#f6f0e4" : "#e8f3eb", color: row.demo ? "#a77642" : "#2a805f", fontSize: 10, fontWeight: 700 }}>
                  {row.demo ? "DEMO" : "Реальный"}
                </span>
              ),
            },
            { key: "status", label: "Статус", render: (row) => statusBadge(row.status) },
          ]}
          statusOptions={["PENDING", "SUCCEEDED", "FAILED"]}
          statusLabels={{ PENDING: "Ожидают", SUCCEEDED: "Успешные", FAILED: "Ошибка" }}
          emptyMessage="Платежей нет."
        />
      </div>
    </div>
  );
}
