import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Factory, PlugZap, RefreshCw, Wrench } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import BrandMark from "@/components/auth/BrandMark";
import UserMenu from "@/components/auth/UserMenu";
import DashboardFilters from "@/components/dashboard/DashboardFilters";
import { Skeleton, StateMessage, stateActionClassName } from "@/components/dashboard/DashboardStates";
import MetricChartPanel, { type ChartSeries } from "@/components/dashboard/MetricChartPanel";
import PlantStatusStrip, { PlantStatusStripSkeleton } from "@/components/dashboard/PlantStatusStrip";
import type { MetricInterval } from "@/interfaces/Dashboard";
import {
  formatClock,
  intervalLabel,
  isInterval,
  isPeriodKey,
  PERIODS,
  timeZoneLabel,
  UNITS,
  type PeriodKey,
} from "@/lib/dashboardFormat";
import { cn } from "@/lib/utils";
import { ApiError } from "@/services/apiError";
import { getAggregatedMetrics, getPlantSummary } from "@/services/dashboardService";
import { getMachinesByPlant } from "@/services/machineApiService";
import { getPlants } from "@/services/plantService";

const REFRESH_MS = 60_000;

// Client errors (4xx) will not fix themselves on retry; 401 is already handled by the API client
const retry = (failureCount: number, error: unknown) =>
  !(error instanceof ApiError && error.status >= 400 && error.status < 500) && failureCount < 2;

const CHARTS: { title: string; unit: string; kind: "line" | "bar"; digits: number; series: ChartSeries[] }[] = [
  {
    title: "Temperature",
    unit: UNITS.temperature,
    kind: "line",
    digits: 1,
    series: [
      { key: "avgTemperature", label: "Average", color: "#60A5FA" },
      { key: "maxTemperature", label: "Maximum", color: "#BFDBFE", dashed: true },
    ],
  },
  {
    title: "Vibration",
    unit: UNITS.vibration,
    kind: "line",
    digits: 2,
    series: [
      { key: "avgVibration", label: "Average", color: "#60A5FA" },
      { key: "maxVibration", label: "Maximum", color: "#BFDBFE", dashed: true },
    ],
  },
  {
    title: "Power",
    unit: UNITS.power,
    kind: "line",
    digits: 2,
    series: [{ key: "averagePower", label: "Average power", color: "#60A5FA" }],
  },
  {
    title: "Energy use",
    unit: UNITS.energy,
    kind: "bar",
    digits: 1,
    series: [{ key: "totalEnergyUsage", label: "Energy", color: "#3B82F6" }],
  },
];

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong.");

const ChartGridSkeleton = () => (
  <div className="grid gap-4 lg:grid-cols-2" aria-hidden="true">
    {CHARTS.map((chart) => (
      <div key={chart.title} className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-3 w-40" />
        <Skeleton className="h-56 w-full rounded-xl" />
      </div>
    ))}
  </div>
);

export default function Dashboard() {
  const [params, setParams] = useSearchParams();

  const updateParams = (changes: Record<string, string | null>) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        Object.entries(changes).forEach(([key, value]) => (value === null ? next.delete(key) : next.set(key, value)));
        return next;
      },
      { replace: true },
    );

  const plantsQuery = useQuery({ queryKey: ["plants"], queryFn: getPlants, retry });
  const plants = plantsQuery.data ?? [];
  const requestedPlant = params.get("plant");
  const plant = plants.find((item) => item.id === requestedPlant) ?? plants[0];
  const plantId = plant?.id ?? "";

  const periodParam = params.get("period");
  const period: PeriodKey = isPeriodKey(periodParam) ? periodParam : "24h";
  const intervalParam = params.get("interval");
  const interval: MetricInterval = isInterval(intervalParam) ? intervalParam : PERIODS[period].interval;

  const machinesQuery = useQuery({
    queryKey: ["machines", plantId],
    queryFn: () => getMachinesByPlant(plantId),
    enabled: Boolean(plantId),
    retry,
  });
  const machines = machinesQuery.data ?? [];
  const machine = machines.find((item) => item.id === params.get("machine")) ?? null;

  const summaryQuery = useQuery({
    queryKey: ["dashboard-summary", plantId],
    queryFn: () => getPlantSummary(plantId),
    enabled: Boolean(plantId),
    refetchInterval: REFRESH_MS,
    retry,
  });

  const metricsQuery = useQuery({
    queryKey: ["dashboard-metrics", plantId, machine?.id ?? null, period, interval],
    queryFn: () => getAggregatedMetrics({ plantId, machineId: machine?.id, hours: PERIODS[period].hours, interval }),
    enabled: Boolean(plantId),
    refetchInterval: REFRESH_MS,
    retry,
  });

  const refreshing = summaryQuery.isFetching || metricsQuery.isFetching;
  const updatedAt = Math.max(summaryQuery.dataUpdatedAt, metricsQuery.dataUpdatedAt);
  const refresh = () => {
    void summaryQuery.refetch();
    void metricsQuery.refetch();
  };

  const periodLabel = PERIODS[period].label;

  const renderContent = () => {
    if (plantsQuery.isPending) {
      return (
        <div className="flex flex-col gap-8" aria-busy="true" aria-label="Loading dashboard">
          <Skeleton className="h-16 w-full max-w-2xl" />
          <PlantStatusStripSkeleton />
          <ChartGridSkeleton />
        </div>
      );
    }

    if (plantsQuery.isError) {
      return (
        <StateMessage
          tone="error"
          icon={<AlertTriangle className="h-6 w-6" />}
          title="Could not load your plants"
          description={errorMessage(plantsQuery.error)}
          action={
            <button type="button" onClick={() => void plantsQuery.refetch()} className={stateActionClassName}>
              Try again
            </button>
          }
        />
      );
    }

    if (!plant) {
      return (
        <StateMessage
          icon={<Factory className="h-6 w-6" />}
          title="No plants yet"
          description="The dashboard shows status and trends for a plant. Create a plant and add its machines to start."
          action={
            <Link to="/plants" className={stateActionClassName}>
              Go to plants
            </Link>
          }
        />
      );
    }

    return (
      <>
        <DashboardFilters
          plants={plants}
          plantId={plantId}
          onPlantChange={(id) => updateParams({ plant: id, machine: null })}
          machines={machines}
          machineId={machine?.id ?? null}
          onMachineChange={(id) => updateParams({ machine: id })}
          period={period}
          onPeriodChange={(key) => updateParams({ period: key, interval: null })}
          interval={interval}
          onIntervalChange={(value) => updateParams({ interval: value })}
        />

        <section aria-labelledby="status-heading" className="flex flex-col gap-3">
          <h2 id="status-heading" className="text-lg font-semibold text-white">
            Plant status <span className="text-sm font-normal text-gray-400">· last 24 hours, whole plant</span>
          </h2>
          {summaryQuery.isPending ? (
            <PlantStatusStripSkeleton />
          ) : summaryQuery.isError ? (
            <StateMessage
              tone="error"
              icon={<AlertTriangle className="h-6 w-6" />}
              title="Could not load the plant status"
              description={errorMessage(summaryQuery.error)}
              action={
                <button type="button" onClick={() => void summaryQuery.refetch()} className={stateActionClassName}>
                  Try again
                </button>
              }
            />
          ) : (
            <PlantStatusStrip summary={summaryQuery.data} />
          )}
        </section>

        <section aria-labelledby="trends-heading" className="flex flex-col gap-3">
          <div className="flex flex-col gap-0.5">
            <h2 id="trends-heading" className="text-lg font-semibold text-white">
              Trends{" "}
              <span className="text-sm font-normal text-gray-400">
                · {periodLabel.toLowerCase()}, {intervalLabel(interval)}
              </span>
            </h2>
            <p className="text-xs text-gray-400">
              {machine ? `Showing ${machine.name} only.` : "Showing all machines of the plant."} Times in your local time (
              {timeZoneLabel()}).
            </p>
          </div>

          {metricsQuery.isPending ? (
            <ChartGridSkeleton />
          ) : metricsQuery.isError ? (
            <StateMessage
              tone="error"
              icon={<AlertTriangle className="h-6 w-6" />}
              title="Could not load the trends"
              description={errorMessage(metricsQuery.error)}
              action={
                <button type="button" onClick={() => void metricsQuery.refetch()} className={stateActionClassName}>
                  Try again
                </button>
              }
            />
          ) : metricsQuery.data.series.length === 0 ? (
            summaryQuery.data?.totalMachines === 0 ? (
              <StateMessage
                icon={<Wrench className="h-6 w-6" />}
                title="This plant has no machines yet"
                description="Machines placed on the floor plan send their readings here. Add machines to see trends."
                action={
                  <Link to={`/plants/${plantId}/blueprint`} className={stateActionClassName}>
                    Open floor plan
                  </Link>
                }
              />
            ) : (
              <StateMessage
                icon={<PlugZap className="h-6 w-6" />}
                title="No telemetry in this period"
                description={`No machine of this plant sent readings in the ${periodLabel.toLowerCase()}. Readings arrive through the IoT gateway; try a longer period.`}
              />
            )
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {CHARTS.map((chart) => (
                <MetricChartPanel
                  key={chart.title}
                  title={chart.title}
                  unit={chart.unit}
                  kind={chart.kind}
                  digits={chart.digits}
                  series={chart.series}
                  points={metricsQuery.data.series}
                  interval={metricsQuery.data.interval}
                  periodLabel={periodLabel}
                />
              ))}
            </div>
          )}
        </section>
      </>
    );
  };

  return (
    <div className="min-h-screen bg-[#0B0F19] text-white selection:bg-blue-500/40">
      <header className="border-b border-white/10">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-6 py-4 lg:px-8">
          <div className="flex items-center gap-6">
            <Link to="/plants" className="rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400">
              <BrandMark />
            </Link>
            <nav aria-label="Main" className="flex items-center gap-1 text-sm">
              <Link
                to="/plants"
                className="rounded-md px-3 py-1.5 text-gray-400 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
              >
                Plants
              </Link>
              <span aria-current="page" className="rounded-md bg-white/[0.06] px-3 py-1.5 font-medium text-white">
                Dashboard
              </span>
            </nav>
          </div>
          <div className="flex items-center gap-3">
            {plant && updatedAt > 0 && (
              <span className="text-xs text-gray-400" aria-live="polite">
                Updated {formatClock(new Date(updatedAt))}
              </span>
            )}
            {plant && (
              <button
                type="button"
                onClick={refresh}
                disabled={refreshing}
                aria-label="Refresh data"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-gray-300 transition-colors hover:bg-white/5 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 disabled:cursor-wait disabled:opacity-60"
              >
                <RefreshCw className={cn("h-4 w-4", refreshing && "animate-spin motion-reduce:animate-none")} aria-hidden="true" />
              </button>
            )}
            <UserMenu className="h-9 w-9 border border-white/10 bg-white/5 text-sm text-gray-200 hover:text-white" />
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-[1440px] flex-col gap-8 px-6 py-8 lg:px-8">
        <div className="flex flex-col gap-1">
          <h1 className="text-3xl font-semibold tracking-tight">Dashboard</h1>
          <p className="text-sm text-gray-400">
            {plant ? `${plant.name}: machine status and telemetry from the API.` : "Machine status and telemetry from the API."}
          </p>
        </div>
        {renderContent()}
      </main>
    </div>
  );
}
