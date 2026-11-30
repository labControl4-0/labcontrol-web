import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, BellOff, CheckCircle2, Factory, RefreshCw, Wrench } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import AlertList from "@/components/alerts/AlertList";
import { Skeleton, StateMessage, stateActionClassName } from "@/components/dashboard/DashboardStates";
import { FilterSelect, Segmented } from "@/components/dashboard/FilterControls";
import AppHeader from "@/components/layout/AppHeader";
import { retryServerErrors, usePlantEvents, useResolveAlert } from "@/hooks/use-alerts";
import { usePlantSummary } from "@/hooks/use-plant-summary";
import StaleNotice from "@/components/monitoring/StaleNotice";
import { alertSeverity, compareAlerts, isOpen, SEVERITY_LABEL, SEVERITY_ORDER, type AlertSeverity } from "@/lib/alerts";
import { formatClock, timeZoneLabel } from "@/lib/dashboardFormat";
import { cn } from "@/lib/utils";
import { getMachinesByPlant } from "@/services/machineApiService";
import { getPlants } from "@/services/plantService";

type StatusFilter = "open" | "resolved" | "all";
type SeverityFilter = AlertSeverity | "all";

const PAGE_SIZE = 50;
// One cheap request: the plant summary carries the number of open alerts
const SUMMARY_REFRESH_MS = 15_000;

const isStatus = (value: string | null): value is StatusFilter => value === "open" || value === "resolved" || value === "all";
const isSeverity = (value: string | null): value is SeverityFilter =>
  value === "all" || SEVERITY_ORDER.includes(value as AlertSeverity);

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong.");

const ListSkeleton = () => (
  <div className="flex flex-col gap-2" aria-hidden="true">
    {Array.from({ length: 4 }, (_, i) => (
      <Skeleton key={i} className="h-24 w-full rounded-xl" />
    ))}
  </div>
);

export default function Alerts() {
  const [params, setParams] = useSearchParams();
  const [visible, setVisible] = useState(PAGE_SIZE);

  const updateParams = (changes: Record<string, string | null>) => {
    setVisible(PAGE_SIZE);
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        Object.entries(changes).forEach(([key, value]) => (value === null ? next.delete(key) : next.set(key, value)));
        return next;
      },
      { replace: true },
    );
  };

  const plantsQuery = useQuery({ queryKey: ["plants"], queryFn: getPlants, retry: retryServerErrors });
  const plants = plantsQuery.data ?? [];
  const plant = plants.find((p) => p.id === params.get("plant")) ?? plants[0];
  const plantId = plant?.id ?? "";

  const machinesQuery = useQuery({
    queryKey: ["machines", plantId],
    queryFn: () => getMachinesByPlant(plantId),
    enabled: Boolean(plantId),
    retry: retryServerErrors,
  });
  const machines = machinesQuery.data;
  // The full list costs one request per machine: it is read once and again only when the
  // plant summary (one request) disagrees with it, which happens when an alert is raised or
  // resolved elsewhere (telemetry, the mobile app); also on window focus and on "Refresh"
  const eventsQuery = usePlantEvents(plantId, machines, false);
  const summaryQuery = usePlantSummary(plantId, SUMMARY_REFRESH_MS);
  const openCount = summaryQuery.data?.openEventsCount;
  const listOpenCount = eventsQuery.data?.events.filter(isOpen).length;
  const listIncomplete = (eventsQuery.data?.failedMachines.length ?? 0) > 0;
  const listBusy = eventsQuery.isFetching;
  const refetchEvents = eventsQuery.refetch;
  // Checked each time the summary arrives. A resolution made on this screen already updated both,
  // so it does not trigger a reload; an incomplete list waits for "Try again" instead of looping
  useEffect(() => {
    if (openCount === undefined || listOpenCount === undefined || listBusy || listIncomplete) return;
    if (openCount !== listOpenCount) void refetchEvents();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [summaryQuery.dataUpdatedAt]);
  const { resolve, resolvingId } = useResolveAlert();

  const statusParam = params.get("status");
  const status: StatusFilter = isStatus(statusParam) ? statusParam : "open";
  const severityParam = params.get("severity");
  const severity: SeverityFilter = isSeverity(severityParam) ? severityParam : "all";
  const machineFilter = machines?.find((m) => m.id === params.get("machine"))?.id ?? "";

  const events = useMemo(() => eventsQuery.data?.events ?? [], [eventsQuery.data]);
  const openEvents = events.filter(isOpen);
  const openBySeverity = (s: AlertSeverity) => openEvents.filter((e) => alertSeverity(e.eventType) === s).length;

  const filtered = useMemo(
    () =>
      events
        .filter((e) => (status === "all" ? true : status === "open" ? isOpen(e) : !isOpen(e)))
        .filter((e) => severity === "all" || alertSeverity(e.eventType) === severity)
        .filter((e) => !machineFilter || e.machineId === machineFilter)
        .sort(compareAlerts),
    [events, status, severity, machineFilter],
  );

  const machineName = (id: string) => machines?.find((m) => m.id === id)?.name ?? "Unknown machine";
  const items = filtered.slice(0, visible).map((event) => ({
    event,
    machineName: machineName(event.machineId),
    machineHref: `/plants/${plantId}/machines/${event.machineId}`,
  }));

  const refreshing = eventsQuery.isFetching || summaryQuery.isFetching;
  const refresh = () => {
    void summaryQuery.refetch();
    void eventsQuery.refetch();
  };
  const updatedAt = Math.max(eventsQuery.dataUpdatedAt, summaryQuery.dataUpdatedAt);
  const failed = eventsQuery.data?.failedMachines ?? [];

  const renderContent = () => {
    if (plantsQuery.isPending) return <ListSkeleton />;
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
          description="Alerts come from the machines of a plant. Create a plant and add its machines to start."
          action={
            <Link to="/plants" className={stateActionClassName}>
              Go to plants
            </Link>
          }
        />
      );
    }

    const filters = (
      <form
        aria-label="Alert filters"
        onSubmit={(e) => e.preventDefault()}
        className="flex flex-wrap items-end gap-x-4 gap-y-3"
      >
        <FilterSelect
          id="alerts-plant"
          label="Plant"
          value={plantId}
          onChange={(id) => updateParams({ plant: id, machine: null })}
          className="min-w-[12rem] flex-1 sm:flex-none"
        >
          {plants.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name || "Untitled plant"}
            </option>
          ))}
        </FilterSelect>
        <FilterSelect
          id="alerts-machine"
          label="Machine"
          value={machineFilter}
          onChange={(id) => updateParams({ machine: id || null })}
          disabled={!machines || machines.length === 0}
          className="min-w-[10rem] flex-1 sm:flex-none"
        >
          <option value="">All machines</option>
          {(machines ?? []).map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </FilterSelect>
        <Segmented
          label="Status"
          value={status}
          onChange={(value) => updateParams({ status: value === "open" ? null : value })}
          options={[
            { value: "open", label: `Open (${openEvents.length})` },
            { value: "resolved", label: "Resolved" },
            { value: "all", label: "All" },
          ]}
        />
        <Segmented
          label="Severity"
          value={severity}
          onChange={(value) => updateParams({ severity: value === "all" ? null : value })}
          options={[
            { value: "all", label: "All" },
            ...SEVERITY_ORDER.map((s) => ({ value: s, label: SEVERITY_LABEL[s] })),
          ]}
        />
      </form>
    );

    const summary = (
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-white/10 bg-white/10 sm:grid-cols-4">
        {[
          { label: "Open alerts", value: openEvents.length, tone: "text-white" },
          { label: "Critical", value: openBySeverity("critical"), tone: "text-red-300" },
          { label: "Warning", value: openBySeverity("warning"), tone: "text-amber-300" },
          { label: "Maintenance", value: openBySeverity("maintenance"), tone: "text-sky-300" },
        ].map((cell) => (
          <div key={cell.label} className="flex flex-col gap-1 bg-[#0F1522] px-4 py-3">
            <dt className="text-xs font-medium text-gray-400">{cell.label}</dt>
            <dd className={cn("text-2xl font-semibold tabular-nums", cell.tone)}>{cell.value}</dd>
          </div>
        ))}
      </dl>
    );

    let list;
    // Errors first: when the machine list fails, the events query never starts and stays "pending"
    if (machinesQuery.isError || eventsQuery.isError) {
      list = (
        <StateMessage
          tone="error"
          icon={<AlertTriangle className="h-6 w-6" />}
          title="Could not load the alerts"
          description={errorMessage(machinesQuery.error ?? eventsQuery.error)}
          action={
            <button
              type="button"
              onClick={() => (machinesQuery.isError ? void machinesQuery.refetch() : refresh())}
              className={stateActionClassName}
            >
              Try again
            </button>
          }
        />
      );
    } else if (machinesQuery.isPending || eventsQuery.isPending) {
      list = <ListSkeleton />;
    } else if (machines && machines.length === 0) {
      list = (
        <StateMessage
          icon={<Wrench className="h-6 w-6" />}
          title="This plant has no machines yet"
          description="Alerts are raised by machines. Place machines on the floor plan to start."
          action={
            <Link to={`/plants/${plantId}/blueprint`} className={stateActionClassName}>
              Open floor plan
            </Link>
          }
        />
      );
    } else if (filtered.length === 0) {
      list =
        status === "open" && severity === "all" && !machineFilter ? (
          <StateMessage
            icon={<CheckCircle2 className="h-6 w-6" />}
            title="No open alerts"
            description="Every machine of this plant is within its limits. New alerts from telemetry or the mobile app appear here."
          />
        ) : (
          <StateMessage
            icon={<BellOff className="h-6 w-6" />}
            title="No alerts match these filters"
            description="Change the status, severity or machine to see other alerts."
            action={
              <button
                type="button"
                onClick={() => updateParams({ status: null, severity: null, machine: null })}
                className={stateActionClassName}
              >
                Clear filters
              </button>
            }
          />
        );
    } else {
      list = (
        <>
          <AlertList items={items} resolvingId={resolvingId} onResolve={resolve} />
          {filtered.length > visible && (
            <button
              type="button"
              onClick={() => setVisible((v) => v + PAGE_SIZE)}
              className={cn(stateActionClassName, "self-center")}
            >
              Show more ({filtered.length - visible} left)
            </button>
          )}
        </>
      );
    }

    return (
      <>
        {filters}
        {summary}
        <StaleNotice
          updatedAt={summaryQuery.dataUpdatedAt}
          intervalMs={SUMMARY_REFRESH_MS}
          failed={summaryQuery.isError && summaryQuery.data !== undefined}
          onRetry={refresh}
        />
        {failed.length > 0 && (
          <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-400/30 bg-amber-400/[0.06] px-4 py-3 text-sm text-amber-200">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            Could not read the alerts of {failed.map((m) => m.name).join(", ")}. The list below may be incomplete.
            <button type="button" onClick={refresh} className="underline underline-offset-2 hover:no-underline">
              Try again
            </button>
          </div>
        )}
        <section aria-labelledby="alerts-list-heading" className="flex flex-col gap-3">
          <div className="flex flex-col gap-0.5">
            <h2 id="alerts-list-heading" className="text-lg font-semibold text-white">
              {status === "open" ? "Open alerts" : status === "resolved" ? "Resolved alerts" : "All alerts"}{" "}
              <span className="text-sm font-normal text-gray-400">· {filtered.length}</span>
            </h2>
            <p className="text-xs text-gray-400">
              Same events the mobile app receives. Checks for new or resolved alerts every 15 seconds. Times in your
              local time ({timeZoneLabel()}).
            </p>
          </div>
          {list}
        </section>
      </>
    );
  };

  return (
    <div className="min-h-screen bg-[#0B0F19] text-white selection:bg-blue-500/40">
      <AppHeader
        current="alerts"
        plantId={plantId || undefined}
        openAlerts={summaryQuery.data?.openEventsCount ?? (eventsQuery.data ? openEvents.length : undefined)}
        actions={
          plant && (
            <>
              {updatedAt > 0 && (
                <span className="text-xs text-gray-400" aria-live="polite">
                  Updated {formatClock(new Date(updatedAt))}
                </span>
              )}
              <button
                type="button"
                onClick={refresh}
                disabled={refreshing}
                aria-label="Refresh alerts"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-gray-300 transition-colors hover:bg-white/5 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 disabled:cursor-wait disabled:opacity-60"
              >
                <RefreshCw className={cn("h-4 w-4", refreshing && "animate-spin motion-reduce:animate-none")} aria-hidden="true" />
              </button>
            </>
          )
        }
      />
      <main className="mx-auto flex max-w-[1440px] flex-col gap-6 px-6 py-8 lg:px-8">
        <div className="flex flex-col gap-1">
          <h1 className="text-3xl font-semibold tracking-tight">Alerts</h1>
          <p className="text-sm text-gray-400">
            {plant ? `${plant.name || "Untitled plant"}: ` : ""}severity, origin, time and resolution of every machine event.
          </p>
        </div>
        {renderContent()}
      </main>
    </div>
  );
}
