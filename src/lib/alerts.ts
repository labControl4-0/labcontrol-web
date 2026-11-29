// Alert rules shared by the alert centre and the machine page. The API stores only the event
// type and message, so severity, origin and metric are derived here from the type, following
// the backend: MQTT threshold rules create ALERTA_* events (and push them as warnings), the
// mobile app creates failure / warning / maintenance / note, and offline sync uses OFFLINE_EVENT.

import type { MachineEvent, MachineMetricReading } from "@/interfaces/MachineEvent";

export type AlertSeverity = "critical" | "warning" | "maintenance" | "info";
// Events posted to the API (by the mobile app or by hand) look the same, so they share one origin
export type AlertOrigin = "telemetry" | "offline" | "user";
export type AlertMetric = "temperature" | "vibration" | "rpm" | "energy";

export const SEVERITY_ORDER: AlertSeverity[] = ["critical", "warning", "maintenance", "info"];

export const SEVERITY_LABEL: Record<AlertSeverity, string> = {
  critical: "Critical",
  warning: "Warning",
  maintenance: "Maintenance",
  info: "Info",
};

export const ORIGIN_LABEL: Record<AlertOrigin, string> = {
  telemetry: "Telemetry (MQTT)",
  offline: "Mobile (offline sync)",
  user: "Reported by a user",
};

export const METRIC_LABEL: Record<AlertMetric, string> = {
  temperature: "Temperature",
  vibration: "Vibration",
  rpm: "Rotation",
  energy: "Energy use",
};

export const METRIC_UNIT: Record<AlertMetric, string> = {
  temperature: "°C",
  vibration: "mm/s",
  rpm: "RPM",
  energy: "kWh",
};

// Metric names used by /api/machine-metrics
export const METRIC_API_NAME: Record<AlertMetric, string> = {
  temperature: "Temperature",
  vibration: "Vibration",
  rpm: "Rpm",
  energy: "EnergyUsage",
};

const TELEMETRY_METRIC: Record<string, AlertMetric> = {
  alerta_temperatura: "temperature",
  alerta_vibracao: "vibration",
  alerta_rpm: "rpm",
  alerta_consumo: "energy",
};

const normalized = (eventType: string) => eventType.trim().toLowerCase();

export const alertMetric = (eventType: string): AlertMetric | null => TELEMETRY_METRIC[normalized(eventType)] ?? null;

export const alertSeverity = (eventType: string): AlertSeverity => {
  const type = normalized(eventType);
  if (["failure", "error", "critical", "fault"].includes(type)) return "critical";
  if (type.startsWith("alerta_") || type === "warning" || type === "alert") return "warning";
  if (type === "maintenance") return "maintenance";
  return "info";
};

export const alertOrigin = (eventType: string): AlertOrigin => {
  const type = normalized(eventType);
  if (type.startsWith("alerta_")) return "telemetry";
  if (type === "offline_event") return "offline";
  return "user";
};

// Titles for the types the mobile app reports; the severity badge already says how serious it is
const REPORTED_TITLE: Record<string, string> = {
  failure: "Failure reported",
  warning: "Warning reported",
  maintenance: "Maintenance requested",
  note: "Note",
};

// Short title for the alert: the metric for telemetry, the event type otherwise
export const alertTitle = (eventType: string) => {
  const metric = alertMetric(eventType);
  if (metric) return `${METRIC_LABEL[metric]} above limit`;
  const reported = REPORTED_TITLE[normalized(eventType)];
  if (reported) return reported;
  const type = eventType.trim().replace(/_/g, " ").toLowerCase();
  return type ? type.charAt(0).toUpperCase() + type.slice(1) : "Event";
};

// Telemetry messages carry the reading and the limit: "...: 92.0°C (Limite: 80°C)"
export const parseReading = (message: string): { value: string; limit: string } | null => {
  const match = message.match(/:\s*([\d.,]+\s*(?:°C|mm\/s|RPM|kWh))\s*\((?:Limite|Limit):\s*([\d.,]+\s*(?:°C|mm\/s|RPM|kWh))\)/i);
  return match ? { value: match[1].replace(/\s+/g, " "), limit: match[2].replace(/\s+/g, " ") } : null;
};

export const isOpen = (event: Pick<MachineEvent, "resolvedAt">) => !event.resolvedAt;

// Open first (most severe, then newest), resolved after (newest first)
export const compareAlerts = (a: MachineEvent, b: MachineEvent) => {
  if (isOpen(a) !== isOpen(b)) return isOpen(a) ? -1 : 1;
  if (isOpen(a)) {
    const bySeverity = SEVERITY_ORDER.indexOf(alertSeverity(a.eventType)) - SEVERITY_ORDER.indexOf(alertSeverity(b.eventType));
    if (bySeverity !== 0) return bySeverity;
  }
  return Date.parse(b.createdAt) - Date.parse(a.createdAt);
};

const LOCALE = "en-GB";

export const formatDateTime = (iso: string) =>
  new Intl.DateTimeFormat(LOCALE, {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(iso));

// "just now", "5 min ago", "3 h ago", "2 days ago"
export const formatRelative = (iso: string, now = Date.now()) => {
  const minutes = Math.round((now - Date.parse(iso)) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? "1 day ago" : `${days} days ago`;
};

// Latest reading of each metric (the API sends one row per metric and reading). The ingestion
// stores 0 for metrics a message did not carry, so 0 counts as "no reading", as in the dashboard.
export const latestReadings = (readings: MachineMetricReading[]) => {
  const latest: Partial<Record<AlertMetric, MachineMetricReading>> = {};
  (Object.keys(METRIC_API_NAME) as AlertMetric[]).forEach((metric) => {
    const apiName = METRIC_API_NAME[metric].toLowerCase();
    const rows = readings.filter((r) => r.name.toLowerCase() === apiName && r.value !== 0);
    if (rows.length > 0) latest[metric] = rows.reduce((a, b) => (Date.parse(b.timestamp) > Date.parse(a.timestamp) ? b : a));
  });
  return latest;
};
