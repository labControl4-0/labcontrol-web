import { describe, expect, it } from "vitest";
import { isLate, isReadingOld, isTrendOld } from "@/lib/staleness";

const NOW = Date.parse("2026-11-30T15:00:00Z");

describe("isLate", () => {
  it("is late only after twice the refresh interval without an update", () => {
    expect(isLate(NOW - 50_000, 30_000, NOW)).toBe(false);
    expect(isLate(NOW - 61_000, 30_000, NOW)).toBe(true);
  });

  it("is never late before the first update", () => {
    expect(isLate(0, 30_000, NOW)).toBe(false);
  });
});

describe("isReadingOld", () => {
  it("flags readings older than 15 minutes", () => {
    expect(isReadingOld("2026-11-30T14:50:00Z", NOW)).toBe(false);
    expect(isReadingOld("2026-11-30T14:40:00Z", NOW)).toBe(true);
  });
});

describe("isTrendOld", () => {
  it("allows two buckets of delay", () => {
    expect(isTrendOld("2026-11-30T13:00:00Z", "hour", NOW)).toBe(false);
    expect(isTrendOld("2026-11-30T12:00:00Z", "hour", NOW)).toBe(true);
    expect(isTrendOld("2026-11-29T00:00:00Z", "day", NOW)).toBe(false);
    expect(isTrendOld("2026-11-27T00:00:00Z", "day", NOW)).toBe(true);
  });

  it("is not old when there is no data at all (the empty state covers it)", () => {
    expect(isTrendOld(undefined, "hour", NOW)).toBe(false);
  });
});
