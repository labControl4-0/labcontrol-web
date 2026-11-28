import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useSessionToken } from "@/hooks/use-session";
import { isTokenValid } from "@/services/session";
import { afterSignInPath } from "./authRedirect";

// Layout route for the sign-in and sign-up screens: a signed-in user goes straight to the app
const RedirectIfAuthenticated = () => {
  const token = useSessionToken();
  const location = useLocation();

  if (isTokenValid(token)) return <Navigate to={afterSignInPath(location.state)} replace />;
  return <Outlet />;
};

export default RedirectIfAuthenticated;
