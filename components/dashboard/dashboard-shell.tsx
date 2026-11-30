"use client";

import { useState, type ReactNode } from "react";
import { DashboardHeader } from "./header";
import { DashboardPageContainer } from "./page-container";
import { DashboardSidebar } from "./sidebar";

export function DashboardShell({ children }: { children: ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const closeSidebar = () => setSidebarOpen(false);

  return (
    <div className="postcode-dashboard">
      {sidebarOpen && (
        <button
          aria-label="Закрыть меню"
          className="dashboard-backdrop"
          onClick={closeSidebar}
          type="button"
        />
      )}
      <DashboardSidebar isOpen={sidebarOpen} onNavigate={closeSidebar} />
      <div className="dashboard-workspace">
        <DashboardHeader
          sidebarOpen={sidebarOpen}
          onToggleSidebar={() => setSidebarOpen((open) => !open)}
        />
        <DashboardPageContainer>{children}</DashboardPageContainer>
      </div>
    </div>
  );
}
