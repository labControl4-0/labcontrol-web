// Single owner of the stored session: token, signed-in user and why the last session ended

export interface SessionUser {
  id: string;
  name: string;
  email: string;
}

export type SessionEndReason = "expired" | "logout";

// "token" is the key the app already used, so existing sessions keep working
const TOKEN_KEY = "token";
const USER_KEY = "user";

const listeners = new Set<() => void>();
let endReason: SessionEndReason | null = null;

const notify = () => listeners.forEach((listener) => listener());

export const getToken = (): string | null => {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
};

export const getSessionUser = (): SessionUser | null => {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as SessionUser) : null;
  } catch {
    return null;
  }
};

export const saveSession = (token: string, user: SessionUser) => {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
  endReason = null;
  notify();
};

export const clearSession = (reason: SessionEndReason) => {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  endReason = reason;
  notify();
};

export const getSessionEndReason = () => endReason;

// Also follows sign-in and sign-out made in other tabs
export const subscribeSession = (listener: () => void) => {
  const onStorage = (event: StorageEvent) => {
    if (event.key === TOKEN_KEY || event.key === null) listener();
  };

  listeners.add(listener);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
};

// Reads the JWT payload only; the signature is checked by the API
const decodePayload = (token: string): Record<string, unknown> | null => {
  const part = token.split(".")[1];
  if (!part) return null;

  try {
    const base64 = part.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(part.length / 4) * 4, "=");
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
  } catch {
    return null;
  }
};

// Expiry time in milliseconds, or null when the token has no "exp" claim
export const getTokenExpiry = (token: string): number | null => {
  const exp = decodePayload(token)?.exp;
  return typeof exp === "number" ? exp * 1000 : null;
};

export const isTokenValid = (token: string | null, now = Date.now()): token is string => {
  if (!token || !decodePayload(token)) return false;
  const expiry = getTokenExpiry(token);
  return expiry === null || expiry > now;
};
