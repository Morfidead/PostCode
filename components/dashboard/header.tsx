import { DashboardButton, DashboardSeparator } from "./dashboard-ui";

interface HeaderProps {
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
}

export function DashboardHeader({ sidebarOpen, onToggleSidebar }: HeaderProps) {
  return (
    <header className="dashboard-header">
      <div className="dashboard-header-start">
        <DashboardButton
          aria-expanded={sidebarOpen}
          aria-label={sidebarOpen ? "Закрыть меню" : "Открыть меню"}
          className="dashboard-menu-toggle"
          onClick={onToggleSidebar}
          type="button"
        >
          <span aria-hidden="true">☰</span>
        </DashboardButton>
        <DashboardSeparator />
        <span className="dashboard-header-title">Администрирование PostCode</span>
      </div>
      <a className="dashboard-header-link" href="/premium">К сайту продукта <span aria-hidden="true">↗</span></a>
    </header>
  );
}
