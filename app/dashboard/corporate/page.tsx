"use client";

import { CorporateAccountPanel } from "@/components/corporate-account-panel";

export default function CorporatePage() {
  return (
    <div className="dash-page">
      <h1>Корпоративный аккаунт</h1>
      <p className="dash-page-sub">Управление компанией, сотрудниками, тарифами и счетами.</p>
      {/* Reuse the existing full-featured corporate panel */}
      <CorporateAccountPanel />
    </div>
  );
}
