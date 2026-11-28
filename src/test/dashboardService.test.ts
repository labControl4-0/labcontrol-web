import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import { getAggregatedMetrics, getPlantSummary } from "@/services/dashboardService";
import { formatBucket, PERIODS, summarize } from "@/lib/dashboardFormat";
import { saveSession } from "@/services/session";

const requestedUrl = (fetchMock: ReturnType<typeof vi.fn>) => new URL(fetchMock.mock.calls[0][0] as string, "http://localhost");

describe("dashboardService", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    saveSession("synthetic-token", { id: "1", name: "Example User", email: "user@example.com" });
    fetchMock = vi.fn(async () => new Response(JSON.stringify({ series: [] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it("asks for the plant summary", async () => {
    await getPlantSummary("plant-1");

    expect(requestedUrl(fetchMock).pathname).toBe("/api/dashboard/plants/plant-1/summary");
  });

  it("builds the aggregated query with a UTC window ending now", async () => {
    const now = new Date("2026-11-28T15:00:00Z");

    await getAggregatedMetrics({ plantId: "plant-1", hours: PERIODS["7d"].hours, interval: "hour", now });

    const url = requestedUrl(fetchMock);
    expect(url.pathname).toBe("/api/dashboard/metrics/aggregated");
    expect(url.searchParams.get("plantId")).toBe("plant-1");
    expect(url.searchParams.get("interval")).toBe("hour");
    expect(url.searchParams.get("endDate")).toBe("2026-11-28T15:00:00.000Z");
    expect(url.searchParams.get("startDate")).toBe("2026-11-21T15:00:00.000Z");
    expect(url.searchParams.has("machineId")).toBe(false);
  });

  it("filters by machine when one is chosen", async () => {
    await getAggregatedMetrics({ plantId: "plant-1", machineId: "machine-9", hours: 24, interval: "day" });

    expect(requestedUrl(fetchMock).searchParams.get("machineId")).toBe("machine-9");
  });
});

describe("dashboard formatting", () => {
  it("summarizes readings while ignoring buckets without samples", () => {
    expect(summarize([0, 60, 0, 70, 65])).toEqual({ min: 60, max: 70, avg: 65 });
    expect(summarize([0, 0])).toBeNull();
  });

  it("labels hourly buckets with time and daily buckets with the date only", () => {
    const hourly = formatBucket("2026-11-28T15:00:00Z", "hour");
    const daily = formatBucket("2026-11-28T00:00:00Z", "day");

    expect(hourly).toMatch(/\d{2}:\d{2}/);
    expect(daily).not.toMatch(/:/);
  });

  it("uses daily buckets by default only for the 30-day period", () => {
    expect(PERIODS["24h"].interval).toBe("hour");
    expect(PERIODS["7d"].interval).toBe("hour");
    expect(PERIODS["30d"].interval).toBe("day");
  });
});
