import type { MetricInterval } from "@/interfaces/Dashboard";
import { PERIODS, type PeriodKey } from "@/lib/dashboardFormat";
import { cn } from "@/lib/utils";

interface Option {
  id: string;
  name: string;
}

interface DashboardFiltersProps {
  plants: Option[];
  plantId: string;
  onPlantChange: (plantId: string) => void;
  machines: Option[];
  machineId: string | null;
  onMachineChange: (machineId: string | null) => void;
  period: PeriodKey;
  onPeriodChange: (period: PeriodKey) => void;
  interval: MetricInterval;
  onIntervalChange: (interval: MetricInterval) => void;
}

const selectClassName =
  "h-10 min-w-0 rounded-lg border border-white/10 bg-[#111827] px-3 text-sm text-white [color-scheme:dark] focus-visible:border-blue-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40";

const labelClassName = "text-xs font-medium text-gray-400";

// Segmented control: one choice of a few, all visible
const Segmented = <T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) => (
  <div className="flex flex-col gap-1.5">
    <span className={labelClassName} id={`${label}-label`}>
      {label}
    </span>
    <div role="group" aria-labelledby={`${label}-label`} className="flex h-10 rounded-lg border border-white/10 bg-[#111827] p-1">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={cn(
            "min-w-[3.25rem] rounded-md px-3 text-sm font-medium text-gray-400 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500",
            option.value === value && "bg-blue-600 text-white hover:text-white",
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  </div>
);

const DashboardFilters = ({
  plants,
  plantId,
  onPlantChange,
  machines,
  machineId,
  onMachineChange,
  period,
  onPeriodChange,
  interval,
  onIntervalChange,
}: DashboardFiltersProps) => (
  <form
    aria-label="Dashboard filters"
    onSubmit={(event) => event.preventDefault()}
    className="flex flex-wrap items-end gap-x-4 gap-y-3"
  >
    <div className="flex min-w-[12rem] flex-1 flex-col gap-1.5 sm:flex-none">
      <label htmlFor="dashboard-plant" className={labelClassName}>
        Plant
      </label>
      <select
        id="dashboard-plant"
        className={selectClassName}
        value={plantId}
        onChange={(event) => onPlantChange(event.target.value)}
      >
        {plants.map((plant) => (
          <option key={plant.id} value={plant.id}>
            {plant.name}
          </option>
        ))}
      </select>
    </div>

    <div className="flex min-w-[10rem] flex-1 flex-col gap-1.5 sm:flex-none">
      <label htmlFor="dashboard-machine" className={labelClassName}>
        Machine (charts)
      </label>
      <select
        id="dashboard-machine"
        className={selectClassName}
        value={machineId ?? ""}
        onChange={(event) => onMachineChange(event.target.value || null)}
        disabled={machines.length === 0}
      >
        <option value="">All machines</option>
        {machines.map((machine) => (
          <option key={machine.id} value={machine.id}>
            {machine.name}
          </option>
        ))}
      </select>
    </div>

    <Segmented
      label="Period"
      value={period}
      onChange={onPeriodChange}
      options={(Object.keys(PERIODS) as PeriodKey[]).map((key) => ({ value: key, label: key }))}
    />

    <Segmented
      label="Interval"
      value={interval}
      onChange={onIntervalChange}
      options={[
        { value: "hour", label: "Hour" },
        { value: "day", label: "Day" },
      ]}
    />
  </form>
);

export default DashboardFilters;
