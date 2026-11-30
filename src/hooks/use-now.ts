import { useEffect, useState } from "react";

// Current time that re-renders every `stepMs`, so "late" warnings appear even when no request
// comes back (the moment they matter most). The timer stops when the screen closes.
export function useNow(stepMs = 15_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), stepMs);
    return () => window.clearInterval(timer);
  }, [stepMs]);
  return now;
}
