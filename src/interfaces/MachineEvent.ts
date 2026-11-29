// Shape returned by /api/machine-events; the mobile app reads the same records
export interface MachineEvent {
  id: string;
  machineId: string;
  eventType: string;
  message: string;
  // UTC, ISO 8601 ending in "Z"
  createdAt: string;
  resolvedAt: string | null;
}

// Shape returned by /api/machine-metrics: one row per metric and reading
export interface MachineMetricReading {
  id: number;
  machineId: string;
  name: string;
  value: number;
  timestamp: string;
}
