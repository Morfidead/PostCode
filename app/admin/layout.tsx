import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import "@/app/dashboard/dashboard.css";
import "./admin-shell.css";

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return <DashboardShell>{children}</DashboardShell>;
}
