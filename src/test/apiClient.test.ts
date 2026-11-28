import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import { api } from "@/services/apiClient";
import { ApiError, PERMISSION_DENIED_MESSAGE } from "@/services/apiError";
import { getSessionEndReason, getToken, saveSession } from "@/services/session";

const USER = { id: "1", name: "Example User", email: "user@example.com" };

const stubFetch = (response: Response | (() => Promise<Response>)) => {
  const fetchMock = vi.fn(typeof response === "function" ? response : async () => response);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};

const errorOf = async (request: Promise<unknown>) => {
  try {
    await request;
  } catch (error) {
    return error as ApiError;
  }
  throw new Error("Expected the request to fail");
};

describe("apiClient", () => {
  beforeEach(() => {
    saveSession("synthetic-token", USER);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it("calls the /api base with the bearer token and parses JSON", async () => {
    const fetchMock = stubFetch(new Response(JSON.stringify([{ id: "p1" }]), { status: 200 }));

    await expect(api.get("/plants")).resolves.toEqual([{ id: "p1" }]);

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/plants");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer synthetic-token");
  });

  it("does not send the token on public routes", async () => {
    const fetchMock = stubFetch(new Response("{}", { status: 200 }));

    await api.post("/Auth/login", { email: "a", password: "b" }, { auth: false });

    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect((init.headers as Record<string, string>).Authorization).toBeUndefined();
  });

  it.each([
    ["plain text", new Response("Email já cadastrado.", { status: 400 }), "Email já cadastrado."],
    ["{ message }", new Response(JSON.stringify({ message: "Plant not found" }), { status: 404 }), "Plant not found"],
    [
      "ProblemDetails",
      new Response(JSON.stringify({ title: "Validation failed", errors: { Name: ["Name is required"] } }), { status: 400 }),
      "Name is required",
    ],
    ["an empty body", new Response(null, { status: 404 }), "The requested item was not found."],
    ["a server error", new Response("System.NullReferenceException at ...", { status: 500 }), "The server could not process the request. Try again later."],
  ])("normalizes errors sent as %s", async (_format, response, message) => {
    stubFetch(response);

    const error = await errorOf(api.get("/plants"));

    expect(error).toBeInstanceOf(ApiError);
    expect(error.message).toBe(message);
  });

  it("ends the session when a protected route answers 401", async () => {
    stubFetch(new Response(null, { status: 401 }));

    const error = await errorOf(api.get("/plants"));

    expect(error.status).toBe(401);
    expect(getToken()).toBeNull();
    expect(getSessionEndReason()).toBe("expired");
  });

  it("keeps the session when a public route answers 401", async () => {
    stubFetch(new Response("Email ou senha inválidos.", { status: 401 }));

    await errorOf(api.post("/Auth/login", {}, { auth: false }));

    expect(getToken()).toBe("synthetic-token");
  });

  it("explains a 403 as missing permission", async () => {
    stubFetch(new Response(null, { status: 403 }));

    const error = await errorOf(api.delete("/plants/p1"));

    expect(error.status).toBe(403);
    expect(error.message).toBe(PERMISSION_DENIED_MESSAGE);
    expect(getToken()).toBe("synthetic-token");
  });

  it("fails with status 0 when the server cannot be reached", async () => {
    stubFetch(async () => {
      throw new TypeError("Failed to fetch");
    });

    const error = await errorOf(api.get("/plants"));

    expect(error.status).toBe(0);
    expect(error.message).toMatch(/could not reach the server/i);
  });

  it("aborts requests that exceed the timeout", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (_url: string, init: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
          }),
      ),
    );

    const error = await errorOf(api.get("/plants", { timeoutMs: 20 }));

    expect(error.status).toBe(0);
    expect(error.message).toMatch(/took too long/i);
  });

  it("refuses protected calls without a session, before reaching the network", async () => {
    localStorage.clear();
    const fetchMock = stubFetch(new Response("[]", { status: 200 }));

    const error = await errorOf(api.get("/plants"));

    expect(error.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
