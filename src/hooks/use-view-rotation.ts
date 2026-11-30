import { useCallback, useEffect, useState } from "react";

interface ViewRotationOptions {
  intervalMs: number;
  // Outside reasons to hold the rotation, such as a hidden tab
  enabled: boolean;
  // Starts (and stays) paused when true, e.g. with prefers-reduced-motion
  startPaused: boolean;
}

// Cycles through `ids`, one every `intervalMs`. Pausing is the viewer's choice (WCAG 2.2.2):
// picking a view or pressing pause holds it until they press play. `ids` must be a stable array.
export function useViewRotation<T extends string>(
  ids: readonly T[],
  { intervalMs, enabled, startPaused }: ViewRotationOptions,
) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(startPaused);

  useEffect(() => {
    if (startPaused) setPaused(true);
  }, [startPaused]);

  const rotating = enabled && !paused;

  // Re-armed on every change, so each view gets its full interval
  useEffect(() => {
    if (!rotating) return;
    const timer = window.setTimeout(() => setIndex((current) => (current + 1) % ids.length), intervalMs);
    return () => window.clearTimeout(timer);
  }, [rotating, index, intervalMs, ids.length]);

  const select = useCallback(
    (id: T) => {
      const next = ids.indexOf(id);
      if (next < 0) return;
      setIndex(next);
      setPaused(true);
    },
    [ids],
  );

  const togglePaused = useCallback(() => setPaused((current) => !current), []);

  return { current: ids[index], paused, rotating, select, togglePaused };
}
