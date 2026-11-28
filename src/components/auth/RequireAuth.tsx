import { useEffect } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useSessionToken } from "@/hooks/use-session";
import { clearSession, getSessionEndReason, getTokenExpiry, isTokenValid } from "@/services/session";
import type { AuthRedirectState } from "./authRedirect";

// Layout route for pages that need a signed-in user
const RequireAuth = () => {
  const token = useSessionToken();
  const location = useLocation();
  const valid = isTokenValid(token);

  // A stored token that is already expired (or unreadable) ends the session
  useEffect(() => {
    if (token && !valid) clearSession("expired");
  }, [token, valid]);

  // Signs the user out the moment the token expires, without waiting for a failing request
  useEffect(() => {
    if (!valid) return;
    const expiry = getTokenExpiry(token);
    if (expiry === null) return;

    const id = window.setTimeout(() => clearSession("expired"), Math.max(expiry - Date.now(), 0));
    return () => window.clearTimeout(id);
  }, [token, valid]);

  if (!valid) {
    const state: AuthRedirectState = {
      from: location.pathname,
      reason: token ? "expired" : getSessionEndReason(),
    };
    return <Navigate to="/" replace state={state} />;
  }

  return <Outlet />;
};

export default RequireAuth;
