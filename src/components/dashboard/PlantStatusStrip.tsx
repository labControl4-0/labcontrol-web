import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import type { PlantSummary } from "@/interfaces/Dashboard";
import { formatNumber, UNITS } from "@/lib/dashboardFormat";
import { cn } from "@/lib/utils";
import { Skeleton } from "./DashboardStates";

interface CellProps {
  label: string;
  value: string;
  unit?: string;
  detail: string;
  dot?: ReactNode;
  action?: ReactNode;
}

const Cell = ({ label, value, unit, detail, dot, action }: CellProps) => (
  <div className="flex min-w-0 flex-col gap-1 bg-[#0F1522] px-4 py-4">
    <dt className="flex items-center gap-2 text-xs font-medium text-gray-400">
      {dot}
      {label}
    </dt>
    <dd className="flex flex-col gap-0.5">
      <span className="text-2xl font-semibold tabular-nums tracking-tight text-white">
        {value}
        {unit && <span className="ml-1 text-sm font-medium text-gray-400">{unit}</span>}
      </span>
      <span className="text-xs text-gray-400">{detail}</span>
      {action}
    </dd>
  </div>
);

// Same status colors as the plant map: green running, amber warning, red stopped
const Dot = ({ className }: { className: string }) => (
  <span aria-hidden="true" className={cn("h-2 w-2 shrink-0 rounded-full", className)} />
);

const metric = (value: number, digits: number) => (value > 0 ? formatNumber(value, digits) : "—");

// Seven cells: the last one spans the leftover columns on the 2- and 4-column grids, so no empty slot shows
const STRIP_GRID =
  "grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-white/10 bg-white/10 sm:grid-cols-4 xl:grid-cols-7 [&>*:last-child]:col-span-2 xl:[&>*:last-child]:col-span-1";

export const PlantStatusStripSkeleton = () => (
  <div className={STRIP_GRID} aria-hidden="true">
    {Array.from({ length: 7 }, (_, index) => (
      <div key={index} className="flex flex-col gap-2 bg-[#0F1522] px-4 py-4">
        <Skeleton className="h-3 w-20" />
        <Skeleton className="h-7 w-16" />
        <Skeleton className="h-3 w-24" />
      </div>
    ))}
  </div>
);

const PlantStatusStrip = ({ summary, plantId }: { summary: PlantSummary; plantId: string }) => {
  const noReadings = "No readings in 24 h";

  return (
    <dl className={STRIP_GRID}>
      <Cell
        label="Active"
        dot={<Dot className="bg-green-500" />}
        value={String(summary.activeMachines)}
        detail={`of ${summary.totalMachines} machine${summary.totalMachines === 1 ? "" : "s"}`}
      />
      <Cell
        label="Not active"
        dot={<Dot className="border-2 border-red-400 bg-red-900" />}
        value={String(summary.offlineMachines)}
        detail="In warning or stopped"
      />
      <Cell
        label="With open alerts"
        dot={<Dot className="bg-amber-400" />}
        value={String(summary.alertMachines)}
        detail={`${summary.openEventsCount} open event${summary.openEventsCount === 1 ? "" : "s"}`}
        action={
          <Link
            to={`/alerts?plant=${plantId}`}
            className="mt-1 w-fit rounded text-xs font-medium text-blue-300 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
          >
            View alerts
          </Link>
        }
      />
      <Cell
        label="Avg temperature"
        value={metric(summary.averageTemperature, 1)}
        unit={summary.averageTemperature > 0 ? UNITS.temperature : undefined}
        detail={summary.averageTemperature > 0 ? "Average, last 24 h" : noReadings}
      />
      <Cell
        label="Avg vibration"
        value={metric(summary.averageVibration, 2)}
        unit={summary.averageVibration > 0 ? UNITS.vibration : undefined}
        detail={summary.averageVibration > 0 ? "Average, last 24 h" : noReadings}
      />
      <Cell
        label="Energy"
        value={metric(summary.totalEnergyAccumulated, 1)}
        unit={summary.totalEnergyAccumulated > 0 ? UNITS.energy : undefined}
        detail={summary.totalEnergyAccumulated > 0 ? "Total, last 24 h" : noReadings}
      />
      <Cell
        label="Avg power"
        value={metric(summary.averagePower, 2)}
        unit={summary.averagePower > 0 ? UNITS.power : undefined}
        detail={summary.averagePower > 0 ? "Average, last 24 h" : noReadings}
      />
    </dl>
  );
};

export default PlantStatusStrip;
