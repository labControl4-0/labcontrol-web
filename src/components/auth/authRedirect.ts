import type { SessionEndReason } from "@/services/session";

// Router state used when a protected route sends the user to the sign-in screen
export interface AuthRedirectState {
  from?: string;
  reason?: SessionEndReason | null;
}

export const DEFAULT_SIGNED_IN_PATH = "/plants";

// Where to go after signing in: back to the page that asked for it, or the plants list
export const afterSignInPath = (state: unknown) => {
  const from = (state as AuthRedirectState | null)?.from;
  return from && from !== "/" && from !== "/register" ? from : DEFAULT_SIGNED_IN_PATH;
};
