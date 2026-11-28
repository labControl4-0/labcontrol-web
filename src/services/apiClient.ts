import { ApiError, toApiError } from "./apiError";
import { clearSession, getToken } from "./session";

// "/api" goes through the nginx proxy; VITE_API_URL points the build at another backend
const API_BASE_URL = ((import.meta.env.VITE_API_URL as string | undefined) ?? "/api").replace(/\/$/, "");
const DEFAULT_TIMEOUT_MS = 15000;

type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export interface RequestOptions {
  // false for public routes such as login and register
  auth?: boolean;
  timeoutMs?: number;
}

export async function apiRequest<T>(
  method: HttpMethod,
  path: string,
  body?: unknown,
  { auth = true, timeoutMs = DEFAULT_TIMEOUT_MS }: RequestOptions = {},
): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";

  if (auth) {
    const token = getToken();
    if (!token) throw new ApiError(401, "You need to sign in to continue.");
    headers.Authorization = `Bearer ${token}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
  } catch (error) {
    const message = controller.signal.aborted
      ? "The server took too long to respond. Try again."
      : "Could not reach the server. Check your connection.";
    throw new ApiError(0, message, error);
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    const error = await toApiError(response);
    // A protected route answering 401 means the token expired or was revoked; on public
    // routes (login) 401 only means wrong credentials, so the session is left alone
    if (response.status === 401 && auth) clearSession("expired");
    throw error;
  }

  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export const api = {
  get: <T>(path: string, options?: RequestOptions) => apiRequest<T>("GET", path, undefined, options),
  post: <T>(path: string, body?: unknown, options?: RequestOptions) => apiRequest<T>("POST", path, body, options),
  put: <T>(path: string, body?: unknown, options?: RequestOptions) => apiRequest<T>("PUT", path, body, options),
  patch: <T>(path: string, body?: unknown, options?: RequestOptions) => apiRequest<T>("PATCH", path, body, options),
  delete: <T = void>(path: string, options?: RequestOptions) => apiRequest<T>("DELETE", path, undefined, options),
};
