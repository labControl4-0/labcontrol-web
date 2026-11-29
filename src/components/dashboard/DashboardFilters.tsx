import type { MetricInterval } from "@/interfaces/Dashboard";
import { PERIODS, type PeriodKey } from "@/lib/dashboardFormat";
import { FilterSelect, Segmented } from "./FilterControls";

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
    <FilterSelect
      id="dashboard-plant"
      label="Plant"
      value={plantId}
      onChange={onPlantChange}
      className="min-w-[12rem] flex-1 sm:flex-none"
    >
      {plants.map((plant) => (
        <option key={plant.id} value={plant.id}>
          {plant.name}
        </option>
      ))}
    </FilterSelect>

    <FilterSelect
      id="dashboard-machine"
      label="Machine (charts)"
      value={machineId ?? ""}
      onChange={(value) => onMachineChange(value || null)}
      disabled={machines.length === 0}
      className="min-w-[10rem] flex-1 sm:flex-none"
    >
      <option value="">All machines</option>
      {machines.map((machine) => (
        <option key={machine.id} value={machine.id}>
          {machine.name}
        </option>
      ))}
    </FilterSelect>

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
