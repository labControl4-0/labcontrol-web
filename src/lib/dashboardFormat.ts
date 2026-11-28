import type { MetricInterval } from "@/interfaces/Dashboard";

export type PeriodKey = "24h" | "7d" | "30d";

export const PERIODS: Record<PeriodKey, { label: string; hours: number; interval: MetricInterval }> = {
  "24h": { label: "Last 24 hours", hours: 24, interval: "hour" },
  "7d": { label: "Last 7 days", hours: 24 * 7, interval: "hour" },
  "30d": { label: "Last 30 days", hours: 24 * 30, interval: "day" },
};

export const isPeriodKey = (value: string | null): value is PeriodKey => value !== null && value in PERIODS;

export const isInterval = (value: string | null): value is MetricInterval => value === "hour" || value === "day";

// Fixed here, as in the API contract: the summary endpoint sends a mis-encoded "°C"
export const UNITS = {
  temperature: "°C",
  vibration: "mm/s",
  energy: "kWh",
  power: "kW",
} as const;

const LOCALE = "en-GB";

export const formatNumber = (value: number, fractionDigits = 1) =>
  new Intl.NumberFormat(LOCALE, { minimumFractionDigits: fractionDigits, maximumFractionDigits: fractionDigits }).format(value);

// Bucket start in the viewer's local time: "28 Nov 14:00" per hour, "28 Nov" per day
export const formatBucket = (iso: string, interval: MetricInterval) =>
  new Intl.DateTimeFormat(LOCALE, {
    day: "2-digit",
    month: "short",
    ...(interval === "hour" ? { hour: "2-digit", minute: "2-digit", hourCycle: "h23" } : {}),
  }).format(new Date(iso));

export const formatClock = (date: Date) =>
  new Intl.DateTimeFormat(LOCALE, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(date);

// "GMT-3": tells the viewer which clock the charts use
export const timeZoneLabel = (date = new Date()) =>
  new Intl.DateTimeFormat(LOCALE, { timeZoneName: "short" }).formatToParts(date).find((part) => part.type === "timeZoneName")
    ?.value ?? "local time";

export const intervalLabel = (interval: MetricInterval) => (interval === "hour" ? "hourly" : "daily");

// Buckets without samples for a metric come back as 0 from the API, so they are left out
export const summarize = (values: number[]) => {
  const present = values.filter((value) => value > 0);
  if (present.length === 0) return null;
  const total = present.reduce((sum, value) => sum + value, 0);
  return { min: Math.min(...present), max: Math.max(...present), avg: total / present.length };
};
