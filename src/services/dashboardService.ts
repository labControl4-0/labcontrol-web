import type { AggregatedMetrics, MetricInterval, PlantSummary } from '../interfaces/Dashboard';
import { api } from './apiClient';

export const getPlantSummary = (plantId: string): Promise<PlantSummary> =>
  api.get<PlantSummary>(`/dashboard/plants/${plantId}/summary`);

export interface AggregatedMetricsQuery {
  plantId: string;
  machineId?: string | null;
  // Window that ends now, in hours
  hours: number;
  interval: MetricInterval;
  now?: Date;
}

export const getAggregatedMetrics = ({ plantId, machineId, hours, interval, now = new Date() }: AggregatedMetricsQuery) => {
  // The API only accepts UTC timestamps ending in "Z", which toISOString always produces
  const params = new URLSearchParams({
    plantId,
    interval,
    startDate: new Date(now.getTime() - hours * 3_600_000).toISOString(),
    endDate: now.toISOString(),
  });
  if (machineId) params.set('machineId', machineId);

  return api.get<AggregatedMetrics>(`/dashboard/metrics/aggregated?${params.toString()}`);
};
