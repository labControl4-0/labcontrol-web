import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { MachineEvent } from "@/interfaces/MachineEvent";
import type { PlantSummary } from "@/interfaces/Dashboard";
import { ApiError } from "@/services/apiError";
import { getEventsByMachine, getPlantEvents, resolveEvent, type PlantEvents } from "@/services/machineEventService";
import type { Machine } from "@/types/editor";

// A resolution made in the mobile app shows up here within this time
export const ALERTS_REFRESH_MS = 30_000;

// Client errors (4xx) will not fix themselves on retry; 401 is already handled by the API client
export const retryServerErrors = (failureCount: number, error: unknown) =>
  !(error instanceof ApiError && error.status >= 400 && error.status < 500) && failureCount < 2;

// Reading the events of a plant costs one request per machine, so callers decide when to refresh:
// pass false to read them only on demand (see the alerts page, which watches the plant summary)
export const usePlantEvents = (
  plantId: string,
  machines: Machine[] | undefined,
  refetchInterval: number | false = ALERTS_REFRESH_MS,
) =>
  useQuery({
    queryKey: ["plant-events", plantId, machines?.map((m) => m.id).join(",") ?? ""],
    queryFn: () => getPlantEvents(machines ?? []),
    enabled: Boolean(plantId) && machines !== undefined,
    refetchInterval,
    retry: retryServerErrors,
  });

export const useMachineEvents = (machineId: string) =>
  useQuery({
    queryKey: ["machine-events", machineId],
    queryFn: () => getEventsByMachine(machineId),
    enabled: Boolean(machineId),
    refetchInterval: ALERTS_REFRESH_MS,
    retry: retryServerErrors,
  });

const messageOf = (error: unknown) =>
  error instanceof ApiError ? error.message : "Could not reach the server. Check your connection and try again.";

// Resolves through the same route the mobile app uses, then updates every list that shows the event
export const useResolveAlert = () => {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: (event: MachineEvent) => resolveEvent(event.id),
    onSuccess: (resolved, event) => {
      const resolvedAt = resolved?.resolvedAt ?? new Date().toISOString();
      const patch = (e: MachineEvent) => (e.id === event.id ? { ...e, resolvedAt } : e);
      queryClient.setQueriesData<PlantEvents>({ queryKey: ["plant-events"] }, (data) =>
        data ? { ...data, events: data.events.map(patch) } : data,
      );
      queryClient.setQueriesData<MachineEvent[]>({ queryKey: ["machine-events", event.machineId] }, (data) =>
        data?.map(patch),
      );
      // Keep the cached plant summary in step, so screens that compare it with their list do not
      // read every machine again for a change they already show
      queryClient.getQueriesData<Machine[]>({ queryKey: ["machines"] }).forEach(([key, list]) => {
        if (!list?.some((m) => m.id === event.machineId)) return;
        queryClient.setQueryData<PlantSummary>(["dashboard-summary", key[1]], (summary) =>
          summary ? { ...summary, openEventsCount: Math.max(0, summary.openEventsCount - 1) } : summary,
        );
      });
      toast.success("Alert resolved.", { description: "It now shows as resolved on the web and in the mobile app." });
    },
    onError: (error) => toast.error("Could not resolve the alert.", { description: messageOf(error) }),
  });
  return {
    resolve: (event: MachineEvent) => mutation.mutate(event),
    resolvingId: mutation.isPending ? (mutation.variables?.id ?? null) : null,
  };
};
