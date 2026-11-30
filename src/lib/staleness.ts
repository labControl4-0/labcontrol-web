// When data on screen can no longer be trusted as current (WEB-07).

// A screen is late when it has not managed to update for more than twice its refresh interval
export const isLate = (updatedAt: number, intervalMs: number, now = Date.now()) =>
  updatedAt > 0 && now - updatedAt > intervalMs * 2;

// Real sensors report every few seconds: no reading for 15 minutes means the machine or the
// gateway stopped sending
export const READING_MAX_AGE_MS = 15 * 60_000;

export const isReadingOld = (timestamp: string, now = Date.now()) => now - Date.parse(timestamp) > READING_MAX_AGE_MS;

// A trend is old when its latest point is more than two buckets behind (2 h hourly, 2 days daily)
export const isTrendOld = (latestBucket: string | undefined, interval: "hour" | "day", now = Date.now()) => {
  if (!latestBucket) return false;
  const bucketMs = interval === "hour" ? 3_600_000 : 86_400_000;
  return now - Date.parse(latestBucket) > bucketMs * 2;
};
