import type { ReactNode } from "react";

export function DashboardPageContainer({ children }: { children: ReactNode }) {
  return <div className="dashboard-page-container">{children}</div>;
}
