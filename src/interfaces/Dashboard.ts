// Shapes returned by the dashboard endpoints of the API (BE-09)

// GET /api/dashboard/plants/{plantId}/summary: always the last 24 hours
export interface PlantSummary {
  plantId: string;
  plantName: string;
  totalMachines: number;
  // Machines whose status is "Active"
  activeMachines: number;
  // Machines with at least one open (unresolved) event
  alertMachines: number;
  // totalMachines - activeMachines: includes machines in warning or stopped
  offlineMachines: number;
  openEventsCount: number;
  averageTemperature: number;
  averageVibration: number;
  totalEnergyAccumulated: number;
  averagePower: number;
}

export type MetricInterval = "hour" | "day";

export interface MetricPoint {
  timestamp: string;
  avgTemperature: number;
  maxTemperature: number;
  avgVibration: number;
  maxVibration: number;
  avgRpm: number;
  totalEnergyUsage: number;
  averagePower: number;
  sampleCount: number;
}

// GET /api/dashboard/metrics/aggregated
export interface AggregatedMetrics {
  plantId: string | null;
  machineId: string | null;
  startDate: string;
  endDate: string;
  interval: MetricInterval;
  series: MetricPoint[];
}
