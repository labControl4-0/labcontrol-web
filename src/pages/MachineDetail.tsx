import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, BellOff, ChevronRight, Clock, LayoutDashboard, Map as MapIcon, PlugZap } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import AlertList from "@/components/alerts/AlertList";
import { Skeleton, StateMessage, stateActionClassName } from "@/components/dashboard/DashboardStates";
import { Segmented } from "@/components/dashboard/FilterControls";
import MetricChartPanel from "@/components/dashboard/MetricChartPanel";
import AppHeader from "@/components/layout/AppHeader";
import { ALERTS_REFRESH_MS, retryServerErrors, useMachineEvents, useResolveAlert } from "@/hooks/use-alerts";
import StaleNotice from "@/components/monitoring/StaleNotice";
import { useNow } from "@/hooks/use-now";
import { isReadingOld } from "@/lib/staleness";
import {
  compareAlerts,
  formatDateTime,
  formatRelative,
  isOpen,
  latestReadings,
  METRIC_LABEL,
  METRIC_UNIT,
  type AlertMetric,
} from "@/lib/alerts";
import { formatNumber, timeZoneLabel, UNITS } from "@/lib/dashboardFormat";
import { MACHINE_STATUS_BG, MACHINE_STATUS_LABEL } from "@/lib/machineStatus";
import { cn } from "@/lib/utils";
import { getAggregatedMetrics } from "@/services/dashboardService";
import { getMachinesByPlant } from "@/services/machineApiService";
import { getMetricsByMachine } from "@/services/machineEventService";
import { getPlantById } from "@/services/plantService";
import { getSectorsByPlant } from "@/services/sectorService";

const REFRESH_MS = 60_000;
// The API has no "latest reading" route: it sends every reading of the machine (~100 KB for a week).
// The four latest values change slowly, so they refresh every 5 minutes and stay cached meanwhile.
const READINGS_REFRESH_MS = 5 * 60_000;
const READING_DIGITS: Record<AlertMetric, number> = { temperature: 1, vibration: 2, rpm: 0, energy: 1 };

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong.");

const linkButton =
  "inline-flex h-9 items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 text-sm font-medium text-gray-100 transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400";

export default function MachineDetail() {
  const { plantId = "", machineId = "" } = useParams<{ plantId: string; machineId: string }>();
  const [showResolved, setShowResolved] = useState<"open" | "all">("open");

  const plantQuery = useQuery({ queryKey: ["plant", plantId], queryFn: () => getPlantById(plantId), retry: retryServerErrors });
  const machinesQuery = useQuery({
    queryKey: ["machines", plantId],
    queryFn: () => getMachinesByPlant(plantId),
    retry: retryServerErrors,
  });
  const sectorsQuery = useQuery({
    queryKey: ["sectors", plantId],
    queryFn: () => getSectorsByPlant(plantId),
    retry: retryServerErrors,
  });
  const machine = machinesQuery.data?.find((m) => m.id === machineId);

  const readingsQuery = useQuery({
    queryKey: ["machine-metrics", machineId],
    queryFn: () => getMetricsByMachine(machineId),
    enabled: Boolean(machine),
    refetchInterval: READINGS_REFRESH_MS,
    staleTime: READINGS_REFRESH_MS,
    retry: retryServerErrors,
  });
  const trendQuery = useQuery({
    queryKey: ["dashboard-metrics", plantId, machineId, "24h", "hour"],
    queryFn: () => getAggregatedMetrics({ plantId, machineId, hours: 24, interval: "hour" }),
    enabled: Boolean(machine),
    refetchInterval: REFRESH_MS,
    retry: retryServerErrors,
  });
  const eventsQuery = useMachineEvents(machine ? machineId : "");
  const { resolve, resolvingId } = useResolveAlert();
  const now = useNow();

  const events = [...(eventsQuery.data ?? [])].sort(compareAlerts);
  const openCount = events.filter(isOpen).length;
  const shownEvents = showResolved === "open" ? events.filter(isOpen) : events;
  const sector = sectorsQuery.data?.find((s) => s.id === machine?.sectorId);
  const latest = readingsQuery.data ? latestReadings(readingsQuery.data) : {};

  const renderBody = () => {
    if (plantQuery.isPending || machinesQuery.isPending) {
      return (
        <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading machine">
          <Skeleton className="h-10 w-72" />
          <Skeleton className="h-24 w-full rounded-2xl" />
          <Skeleton className="h-64 w-full rounded-2xl" />
        </div>
      );
    }
    if (plantQuery.isError || machinesQuery.isError) {
      return (
        <StateMessage
          tone="error"
          icon={<AlertTriangle className="h-6 w-6" />}
          title="Could not load this machine"
          description={errorMessage(plantQuery.error ?? machinesQuery.error)}
          action={
            <Link to="/plants" className={stateActionClassName}>
              Back to plants
            </Link>
          }
        />
      );
    }
    if (!machine) {
      return (
        <StateMessage
          icon={<AlertTriangle className="h-6 w-6" />}
          title="Machine not found"
          description="It may have been deleted from the floor plan."
          action={
            <Link to={`/alerts?plant=${plantId}`} className={stateActionClassName}>
              Back to alerts
            </Link>
          }
        />
      );
    }

    return (
      <>
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-sm text-gray-400">
          <Link to="/plants" className="hover:text-white">
            Plants
          </Link>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
          <Link to={`/plants/${plantId}/blueprint`} className="hover:text-white">
            {plantQuery.data?.name || "Untitled plant"}
          </Link>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
          <span aria-current="page" className="text-gray-200">
            {machine.name}
          </span>
        </nav>

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-2">
            <h1 className="flex flex-wrap items-center gap-3 text-3xl font-semibold tracking-tight">
              {machine.name}
              <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-sm font-medium text-gray-200">
                <span aria-hidden="true" className={cn("h-2 w-2 rounded-full", MACHINE_STATUS_BG[machine.status])} />
                {MACHINE_STATUS_LABEL[machine.status]}
              </span>
            </h1>
            <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
              <div className="flex gap-1.5">
                <dt className="text-gray-400">Model</dt>
                <dd className="text-gray-200">{machine.model || "Not set"}</dd>
              </div>
              <div className="flex gap-1.5">
                <dt className="text-gray-400">Sector</dt>
                <dd className="text-gray-200">{sector?.name || "No sector"}</dd>
              </div>
              <div className="flex gap-1.5">
                <dt className="text-gray-400">Open alerts</dt>
                <dd className={cn("tabular-nums", openCount > 0 ? "text-amber-300" : "text-gray-200")}>
                  {eventsQuery.data ? openCount : "…"}
                </dd>
              </div>
            </dl>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to={`/plants/${plantId}/blueprint`} className={linkButton}>
              <MapIcon className="h-4 w-4" aria-hidden="true" />
              Floor plan
            </Link>
            <Link to={`/dashboard?plant=${plantId}&machine=${machineId}`} className={linkButton}>
              <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
              Dashboard
            </Link>
          </div>
        </div>

        <StaleNotice
          updatedAt={eventsQuery.dataUpdatedAt}
          intervalMs={ALERTS_REFRESH_MS}
          failed={(eventsQuery.isError && eventsQuery.data !== undefined) || (trendQuery.isError && trendQuery.data !== undefined)}
          onRetry={() => {
            void eventsQuery.refetch();
            void trendQuery.refetch();
            void readingsQuery.refetch();
          }}
        />

        <section aria-labelledby="readings-heading" className="flex flex-col gap-3">
          <h2 id="readings-heading" className="text-lg font-semibold text-white">
            Latest readings
          </h2>
          {readingsQuery.isPending ? (
            <Skeleton className="h-24 w-full rounded-2xl" />
          ) : readingsQuery.isError && !readingsQuery.data ? (
            <StateMessage
              tone="error"
              icon={<AlertTriangle className="h-6 w-6" />}
              title="Could not load the readings"
              description={errorMessage(readingsQuery.error)}
              action={
                <button type="button" onClick={() => void readingsQuery.refetch()} className={stateActionClassName}>
                  Try again
                </button>
              }
            />
          ) : (
            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-white/10 bg-white/10 lg:grid-cols-4">
              {(Object.keys(METRIC_LABEL) as AlertMetric[]).map((metric) => {
                const reading = latest[metric];
                const old = reading ? isReadingOld(reading.timestamp, now) : false;
                return (
                  <div key={metric} className="flex flex-col gap-1 bg-[#0F1522] px-4 py-4">
                    <dt className="text-xs font-medium text-gray-400">{METRIC_LABEL[metric]}</dt>
                    <dd className="flex flex-col gap-0.5">
                      <span className="text-2xl font-semibold tabular-nums text-white">
                        {reading ? formatNumber(reading.value, READING_DIGITS[metric]) : "—"}
                        {reading && <span className="ml-1 text-sm font-medium text-gray-400">{METRIC_UNIT[metric]}</span>}
                      </span>
                      <span className={cn("text-xs", old ? "flex items-center gap-1 font-medium text-amber-300" : "text-gray-400")}>
                        {old && <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                        {reading ? (
                          <time dateTime={reading.timestamp}>
                            {old ? `No new reading for ${formatRelative(reading.timestamp, now).replace(" ago", "")}` : formatRelative(reading.timestamp, now)} ·{" "}
                            {formatDateTime(reading.timestamp)}
                          </time>
                        ) : (
                          "No readings yet"
                        )}
                      </span>
                    </dd>
                  </div>
                );
              })}
            </dl>
          )}
        </section>

        <section aria-labelledby="machine-alerts-heading" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-col gap-0.5">
              <h2 id="machine-alerts-heading" className="text-lg font-semibold text-white">
                Alerts
              </h2>
              <p className="text-xs text-gray-400">Times in your local time ({timeZoneLabel()}).</p>
            </div>
            <Segmented
              label="Show"
              value={showResolved}
              onChange={(value: "open" | "all") => setShowResolved(value)}
              options={[
                { value: "open", label: `Open (${openCount})` },
                { value: "all", label: `All (${events.length})` },
              ]}
            />
          </div>
          {eventsQuery.isPending ? (
            <Skeleton className="h-24 w-full rounded-xl" />
          ) : eventsQuery.isError ? (
            <StateMessage
              tone="error"
              icon={<AlertTriangle className="h-6 w-6" />}
              title="Could not load the alerts"
              description={errorMessage(eventsQuery.error)}
              action={
                <button type="button" onClick={() => void eventsQuery.refetch()} className={stateActionClassName}>
                  Try again
                </button>
              }
            />
          ) : shownEvents.length === 0 ? (
            <StateMessage
              icon={<BellOff className="h-6 w-6" />}
              title={showResolved === "open" ? "No open alerts" : "No alerts yet"}
              description={
                showResolved === "open"
                  ? "This machine is within its limits."
                  : "Alerts appear here when telemetry passes a limit or someone reports an event."
              }
            />
          ) : (
            <AlertList
              items={shownEvents.map((event) => ({ event, machineName: machine.name }))}
              resolvingId={resolvingId}
              onResolve={resolve}
            />
          )}
        </section>

        <section aria-labelledby="trend-heading" className="flex flex-col gap-3">
          <h2 id="trend-heading" className="text-lg font-semibold text-white">
            Last 24 hours <span className="text-sm font-normal text-gray-400">· hourly</span>
          </h2>
          {trendQuery.isPending ? (
            <Skeleton className="h-64 w-full rounded-2xl" />
          ) : trendQuery.isError ? (
            <StateMessage
              tone="error"
              icon={<AlertTriangle className="h-6 w-6" />}
              title="Could not load the trend"
              description={errorMessage(trendQuery.error)}
            />
          ) : trendQuery.data.series.length === 0 ? (
            <StateMessage
              icon={<PlugZap className="h-6 w-6" />}
              title="No telemetry in the last 24 hours"
              description="Readings arrive through the IoT gateway. Older readings are in the dashboard with a longer period."
            />
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              <MetricChartPanel
                title="Temperature"
                unit={UNITS.temperature}
                kind="line"
                digits={1}
                series={[
                  { key: "avgTemperature", label: "Average", color: "#60A5FA" },
                  { key: "maxTemperature", label: "Maximum", color: "#BFDBFE", dashed: true },
                ]}
                points={trendQuery.data.series}
                interval="hour"
                periodLabel="Last 24 hours"
              />
              <MetricChartPanel
                title="Vibration"
                unit={UNITS.vibration}
                kind="line"
                digits={2}
                series={[
                  { key: "avgVibration", label: "Average", color: "#60A5FA" },
                  { key: "maxVibration", label: "Maximum", color: "#BFDBFE", dashed: true },
                ]}
                points={trendQuery.data.series}
                interval="hour"
                periodLabel="Last 24 hours"
              />
            </div>
          )}
        </section>
      </>
    );
  };

  return (
    <div className="min-h-screen bg-[#0B0F19] text-white selection:bg-blue-500/40">
      <AppHeader current={null} plantId={plantId} />
      <main className="mx-auto flex max-w-[1440px] flex-col gap-6 px-6 py-8 lg:px-8">{renderBody()}</main>
    </div>
  );
}
