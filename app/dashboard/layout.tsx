import type { ReactNode } from "react";
import { DashboardPersonalShell } from "@/components/dashboard-personal/shell";
import "./dashboard.css";

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return <DashboardPersonalShell>{children}</DashboardPersonalShell>;
}
