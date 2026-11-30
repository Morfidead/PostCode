import type { ButtonHTMLAttributes, ReactNode } from "react";

type DashboardButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "quiet";
};

export function DashboardButton({
  className = "",
  variant = "quiet",
  ...props
}: DashboardButtonProps) {
  return (
    <button
      className={`dashboard-button dashboard-button--${variant} ${className}`.trim()}
      {...props}
    />
  );
}

export function DashboardBadge({ children }: { children: ReactNode }) {
  return <span className="dashboard-badge">{children}</span>;
}

export function DashboardSeparator() {
  return <span aria-hidden="true" className="dashboard-separator" />;
}
