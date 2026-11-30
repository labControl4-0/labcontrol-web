import { useQuery } from "@tanstack/react-query";
import { getPlantSummary } from "@/services/dashboardService";
import { retryServerErrors } from "./use-alerts";

export const plantSummaryKey = (plantId: string) => ["dashboard-summary", plantId] as const;

// Plant summary aggregated by the backend: one request gives machine counts, 24 h averages and the
// number of open events of the whole plant. Screens that only need those numbers use this instead
// of reading every machine. Several screens share the cache; each sets how often it refreshes.
export const usePlantSummary = (plantId: string, refetchInterval: number) =>
  useQuery({
    queryKey: plantSummaryKey(plantId),
    queryFn: () => getPlantSummary(plantId),
    enabled: Boolean(plantId),
    refetchInterval,
    retry: retryServerErrors,
  });
