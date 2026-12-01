import { useCallback, useEffect, useState } from "react";

// Full screen for the whole page. `supported` is false where the browser does not allow it
// (e.g. iPhone Safari, or an iframe without permission), so callers can hide their control.
export function useFullscreen() {
  const supported = typeof document !== "undefined" && Boolean(document.fullscreenEnabled);
  const [active, setActive] = useState(() => typeof document !== "undefined" && Boolean(document.fullscreenElement));

  // Also follows Esc and F11, which leave full screen without going through toggle()
  useEffect(() => {
    const onChange = () => setActive(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const toggle = useCallback(async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      // The browser refused (no user gesture or not allowed): the page stays as it was
    }
  }, []);

  return { supported, active, toggle };
}
