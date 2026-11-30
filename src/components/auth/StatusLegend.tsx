import MachineStatusDot, { type MachineStatus } from "./MachineStatusDot";

const items: { status: MachineStatus; label: string }[] = [
  { status: "running", label: "Running" },
  { status: "warning", label: "Warning" },
  { status: "stopped", label: "Stopped" },
];

interface StatusLegendProps {
  // Machines in each status; without it the legend only names the colours
  counts?: Record<MachineStatus, number>;
}

const StatusLegend = ({ counts }: StatusLegendProps) => {
  return (
    <ul aria-label="Machine status legend" className="flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-gray-300">
      {items.map((item) => (
        <li key={item.status} className="flex items-center gap-2">
          <MachineStatusDot status={item.status} size="sm" />
          {item.label}
          {counts && <span className="min-w-[1.2ch] font-semibold tabular-nums text-white">{counts[item.status]}</span>}
        </li>
      ))}
    </ul>
  );
};

export default StatusLegend;
