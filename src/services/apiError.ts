// Every failed API call becomes an ApiError, whatever format the backend used for the error

export class ApiError extends Error {
  readonly status: number;
  readonly details?: unknown;

  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

export const PERMISSION_DENIED_MESSAGE = "You don't have permission to do this.";
export const SESSION_EXPIRED_MESSAGE = "Your session has expired. Please sign in again.";

const defaultMessage = (status: number) => {
  if (status === 400) return "The request is invalid. Check the data and try again.";
  if (status === 401) return SESSION_EXPIRED_MESSAGE;
  if (status === 403) return PERMISSION_DENIED_MESSAGE;
  if (status === 404) return "The requested item was not found.";
  if (status >= 500) return "The server could not process the request. Try again later.";
  return `Request failed (status ${status}).`;
};

// The API answers errors as plain text, { message }, ASP.NET ProblemDetails or an empty body
const messageFromBody = (body: unknown): string | null => {
  if (typeof body === "string") return body.trim() || null;
  if (!body || typeof body !== "object") return null;

  const record = body as Record<string, unknown>;
  if (typeof record.message === "string") return record.message;

  if (record.errors && typeof record.errors === "object") {
    const first = Object.values(record.errors as Record<string, unknown>).flat()[0];
    if (typeof first === "string") return first;
  }

  if (typeof record.title === "string") return record.title;
  return null;
};

export const toApiError = async (response: Response): Promise<ApiError> => {
  // 403 always explains the missing permission, whatever the body says
  if (response.status === 403) return new ApiError(403, PERMISSION_DENIED_MESSAGE);

  const text = await response.text().catch(() => "");
  let body: unknown = text;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    // Plain-text error: keep the text as it is
  }

  // Server errors may carry internal details: the user gets a generic message, the body stays in details
  const message =
    response.status >= 500 ? defaultMessage(response.status) : messageFromBody(body) ?? defaultMessage(response.status);
  return new ApiError(response.status, message.slice(0, 300), body);
};
