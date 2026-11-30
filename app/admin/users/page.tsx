"use client";

import { useState } from "react";
import { requestApi, isRecord } from "@/components/ui/api";
import { formatDate } from "@/components/ui/utils";
import { ResourceTable, renderDate, statusBadge } from "@/components/admin/resource-table";

type UserRow = {
  id: string;
  email: string;
  fullName: string;
  role: string;
  status: string;
  createdAt: string;
};

export default function AdminUsersPage() {
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);

  async function handleAction(row: UserRow, action: string) {
    setNotice(""); setError("");
    try {
      if (action === "toggle-status") {
        const newStatus = row.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
        await requestApi(`/api/admin/users/${encodeURIComponent(row.id)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: newStatus }),
        });
        setNotice(`Пользователь ${row.email} — статус изменён на ${newStatus}.`);
        setReload((r) => r + 1);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка.");
    }
  }

  return (
    <div className="dash-page">
      <h1>Пользователи</h1>
      <p className="dash-page-sub">Управление аккаунтами пользователей.</p>
      {error && <p className="dash-error" role="alert" style={{ marginBottom: 14 }}>{error}</p>}
      {notice && <p className="dash-notice" role="status" style={{ marginBottom: 14 }}>{notice}</p>}
      <div className="dash-panel">
        <ResourceTable<UserRow>
          key={reload}
          endpoint="/api/admin/users"
          collectionKey="items"
          columns={[
            { key: "fullName", label: "Имя" },
            { key: "email", label: "Email" },
            { key: "role", label: "Роль" },
            { key: "status", label: "Статус", render: (row) => statusBadge(row.status) },
            { key: "createdAt", label: "Дата регистрации", render: (row) => renderDate(row.createdAt) },
          ]}
          statusOptions={["ACTIVE", "SUSPENDED"]}
          statusLabels={{ ACTIVE: "Активные", SUSPENDED: "Заблокированные" }}
          rowActions={[{ id: "toggle-status", label: "Вкл/выкл" }]}
          onRowAction={(row, action) => void handleAction(row as UserRow, action)}
          emptyMessage="Пользователей нет."
        />
      </div>
    </div>
  );
}
