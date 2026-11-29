import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import BrandMark from "@/components/auth/BrandMark";
import UserMenu from "@/components/auth/UserMenu";
import { cn } from "@/lib/utils";

type Section = "dashboard" | "alerts" | null;

interface AppHeaderProps {
  current: Section;
  // Keeps the chosen plant when moving between dashboard and alerts
  plantId?: string;
  openAlerts?: number;
  // Page-specific controls (last update, refresh)
  actions?: ReactNode;
}

const linkClass =
  "rounded-md px-3 py-1.5 text-gray-400 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400";
const currentClass = "rounded-md bg-white/[0.06] px-3 py-1.5 font-medium text-white";

// Header of the monitoring pages (dark, same as the dashboard)
const AppHeader = ({ current, plantId, openAlerts, actions }: AppHeaderProps) => {
  const query = plantId ? `?plant=${plantId}` : "";
  const alertsLabel = (
    <>
      Alerts
      {openAlerts !== undefined && openAlerts > 0 && (
        <span className="ml-1.5 rounded-full bg-amber-400/15 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-amber-300">
          {openAlerts}
          <span className="sr-only"> open</span>
        </span>
      )}
    </>
  );

  return (
    <header className="border-b border-white/10">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-6 py-4 lg:px-8">
        <div className="flex items-center gap-6">
          <Link to="/plants" className="rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400">
            <BrandMark />
          </Link>
          <nav aria-label="Main" className="flex items-center gap-1 text-sm">
            <Link to="/plants" className={linkClass}>
              Plants
            </Link>
            {current === "dashboard" ? (
              <span aria-current="page" className={currentClass}>
                Dashboard
              </span>
            ) : (
              <Link to={`/dashboard${query}`} className={linkClass}>
                Dashboard
              </Link>
            )}
            {current === "alerts" ? (
              <span aria-current="page" className={cn(currentClass, "inline-flex items-center")}>
                {alertsLabel}
              </span>
            ) : (
              <Link to={`/alerts${query}`} className={cn(linkClass, "inline-flex items-center")}>
                {alertsLabel}
              </Link>
            )}
          </nav>
        </div>
        <div className="flex items-center gap-3">
          {actions}
          <UserMenu className="h-9 w-9 border border-white/10 bg-white/5 text-sm text-gray-200 hover:text-white" />
        </div>
      </div>
    </header>
  );
};

export default AppHeader;
