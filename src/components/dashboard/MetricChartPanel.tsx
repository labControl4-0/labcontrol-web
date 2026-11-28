import { useId, useState } from "react";
import { Table2 } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { MetricInterval, MetricPoint } from "@/interfaces/Dashboard";
import { formatBucket, formatNumber, intervalLabel, summarize } from "@/lib/dashboardFormat";
import { cn } from "@/lib/utils";

type NumericKey = Exclude<keyof MetricPoint, "timestamp">;

export interface ChartSeries {
  key: NumericKey;
  label: string;
  color: string;
  dashed?: boolean;
}

interface MetricChartPanelProps {
  title: string;
  unit: string;
  points: MetricPoint[];
  series: ChartSeries[];
  kind: "line" | "bar";
  interval: MetricInterval;
  periodLabel: string;
  digits?: number;
}

const axisTick = { fill: "#9CA3AF", fontSize: 11 };

interface TooltipPayload {
  dataKey: string;
  value: number | null;
  color: string;
  name: string;
}

const ChartTooltip = ({ active, label, payload, unit, digits }: {
  active?: boolean;
  label?: string;
  payload?: TooltipPayload[];
  unit: string;
  digits: number;
}) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-white/10 bg-[#0B0F19] px-3 py-2 text-xs shadow-[0_8px_24px_rgba(0,0,0,0.45)]">
      <p className="mb-1 font-medium text-gray-300">{label}</p>
      {payload.map((entry) => (
        <p key={entry.dataKey} className="flex items-center gap-2 tabular-nums text-white">
          <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ backgroundColor: entry.color }} />
          {entry.name}: {entry.value === null ? "—" : `${formatNumber(entry.value, digits)} ${unit}`}
        </p>
      ))}
    </div>
  );
};

const MetricChartPanel = ({ title, unit, points, series, kind, interval, periodLabel, digits = 1 }: MetricChartPanelProps) => {
  const [showTable, setShowTable] = useState(false);
  const tableId = useId();
  const caption = `${periodLabel} · ${intervalLabel(interval)}`;

  // A metric with no samples in a bucket comes back as 0: drawn as a gap, not as a drop to zero
  const data = points.map((point) => ({
    time: formatBucket(point.timestamp, interval),
    ...Object.fromEntries(series.map(({ key }) => [key, point[key] > 0 ? point[key] : null])),
  }));

  const primary = summarize(points.map((point) => point[series[0].key]));
  const textSummary = primary
    ? `${series[0].label}, ${caption}: lowest ${formatNumber(primary.min, digits)} ${unit}, highest ${formatNumber(primary.max, digits)} ${unit}, average ${formatNumber(primary.avg, digits)} ${unit}.`
    : `No ${title.toLowerCase()} readings in this period.`;

  return (
    <section aria-label={`${title} (${unit})`} className="flex min-w-0 flex-col gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
      <header className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h3 className="text-base font-semibold text-white">
            {title} <span className="font-normal text-gray-400">({unit})</span>
          </h3>
          <p className="text-xs text-gray-400">{caption}</p>
        </div>
        {primary && (
          <button
            type="button"
            aria-expanded={showTable}
            aria-controls={tableId}
            onClick={() => setShowTable((current) => !current)}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-white/10 px-2.5 text-xs font-medium text-gray-300 transition-colors hover:bg-white/5 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
          >
            <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
            {showTable ? "View as chart" : "View as table"}
          </button>
        )}
      </header>

      <p className="sr-only">{textSummary}</p>

      {!primary ? (
        <p className="flex h-56 items-center justify-center rounded-xl border border-dashed border-white/10 text-sm text-gray-400">
          No readings for this metric in this period.
        </p>
      ) : showTable ? (
        <div id={tableId} className="h-56 overflow-auto rounded-xl border border-white/10">
          <table className="w-full text-left text-xs">
            <caption className="sr-only">{`${title} in ${unit}, ${caption}`}</caption>
            <thead className="sticky top-0 bg-[#111827] text-gray-400">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">Time</th>
                {series.map((item) => (
                  <th key={item.key} scope="col" className="px-3 py-2 text-right font-medium">
                    {item.label} ({unit})
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="tabular-nums text-gray-200">
              {[...points].reverse().map((point) => (
                <tr key={point.timestamp} className="border-t border-white/5">
                  <th scope="row" className="px-3 py-1.5 font-normal text-gray-300">
                    {formatBucket(point.timestamp, interval)}
                  </th>
                  {series.map((item) => (
                    <td key={item.key} className="px-3 py-1.5 text-right">
                      {point[item.key] > 0 ? formatNumber(point[item.key], digits) : "—"}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="h-56" aria-hidden="true">
          <ResponsiveContainer width="100%" height="100%">
            {kind === "bar" ? (
              <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 0 }}>
                <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.06)" />
                <XAxis dataKey="time" tick={axisTick} tickLine={false} axisLine={false} minTickGap={28} />
                <YAxis tick={axisTick} tickLine={false} axisLine={false} width={44} tickFormatter={(v: number) => formatNumber(v, 0)} />
                <Tooltip cursor={{ fill: "rgba(255,255,255,0.04)" }} content={<ChartTooltip unit={unit} digits={digits} />} />
                {series.map((item) => (
                  <Bar
                    key={item.key}
                    dataKey={item.key}
                    name={item.label}
                    fill={item.color}
                    radius={[3, 3, 0, 0]}
                    maxBarSize={18}
                    isAnimationActive={false}
                  />
                ))}
              </BarChart>
            ) : (
              <LineChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 0 }}>
                <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.06)" />
                <XAxis dataKey="time" tick={axisTick} tickLine={false} axisLine={false} minTickGap={28} />
                <YAxis
                  tick={axisTick}
                  tickLine={false}
                  axisLine={false}
                  width={44}
                  domain={["auto", "auto"]}
                  tickFormatter={(v: number) => formatNumber(v, digits > 1 ? 1 : 0)}
                />
                <Tooltip cursor={{ stroke: "rgba(255,255,255,0.15)" }} content={<ChartTooltip unit={unit} digits={digits} />} />
                {series.map((item) => (
                  <Line
                    key={item.key}
                    type="monotone"
                    dataKey={item.key}
                    name={item.label}
                    stroke={item.color}
                    strokeWidth={item.dashed ? 1.5 : 2}
                    strokeDasharray={item.dashed ? "4 4" : undefined}
                    dot={false}
                    connectNulls={false}
                    isAnimationActive={false}
                  />
                ))}
              </LineChart>
            )}
          </ResponsiveContainer>
        </div>
      )}

      {series.length > 1 && primary && (
        <ul className="flex flex-wrap gap-4 text-xs text-gray-400" aria-hidden="true">
          {series.map((item) => (
            <li key={item.key} className="flex items-center gap-2">
              <span
                className={cn("h-0.5 w-4", item.dashed && "border-t-2 border-dashed bg-transparent")}
                style={item.dashed ? { borderColor: item.color } : { backgroundColor: item.color }}
              />
              {item.label}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

export default MetricChartPanel;
