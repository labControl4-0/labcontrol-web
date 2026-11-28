import * as React from "react";
import { getToken, subscribeSession } from "@/services/session";

// Re-renders when the session starts or ends, in this tab or in another one
export function useSessionToken() {
  return React.useSyncExternalStore(subscribeSession, getToken, () => null);
}
