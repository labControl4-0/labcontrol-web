import { afterEach, describe, it, expect, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import AuthLayout from "@/components/auth/AuthLayout";
import RedirectIfAuthenticated from "@/components/auth/RedirectIfAuthenticated";
import RequireAuth from "@/components/auth/RequireAuth";
import LoginPage from "@/pages/Login";
import { logout } from "@/services/authService";
import { clearSession, getToken, getTokenExpiry, isTokenValid, saveSession, subscribeSession } from "@/services/session";

const USER = { id: "1", name: "Example User", email: "user@example.com" };

// Unsigned JWT with the given payload: the web only reads it, the API checks the signature
const makeToken = (payload: Record<string, unknown>) => {
  const encode = (value: object) => btoa(JSON.stringify(value)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode(payload)}.signature`;
};

const tokenExpiringIn = (seconds: number) => makeToken({ sub: "1", exp: Math.floor(Date.now() / 1000) + seconds });

const renderApp = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<RedirectIfAuthenticated />}>
          <Route element={<AuthLayout />}>
            <Route path="/" element={<LoginPage />} />
          </Route>
        </Route>
        <Route element={<RequireAuth />}>
          <Route path="/plants" element={<h1>Plants page</h1>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );

const expiredNotice = () => screen.queryByText("Your session has expired. Please sign in again.");

describe("session", () => {
  afterEach(() => localStorage.clear());

  it("reads the token expiry from the JWT", () => {
    const token = makeToken({ exp: 2000000000 });

    expect(getTokenExpiry(token)).toBe(2000000000 * 1000);
    expect(isTokenValid(token, 1999999999 * 1000)).toBe(true);
    expect(isTokenValid(token, 2000000001 * 1000)).toBe(false);
    expect(isTokenValid("not-a-jwt")).toBe(false);
    expect(isTokenValid(null)).toBe(false);
  });

  it("notifies subscribers when the session starts and ends", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeSession(listener);

    saveSession(tokenExpiringIn(60), USER);
    clearSession("logout");
    unsubscribe();
    saveSession(tokenExpiringIn(60), USER);

    expect(listener).toHaveBeenCalledTimes(2);
  });
});

describe("route guards", () => {
  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
  });

  it("sends a visitor without a session to the sign-in screen", () => {
    renderApp("/plants");

    expect(screen.getByRole("heading", { name: "Sign in" })).toBeInTheDocument();
    expect(expiredNotice()).not.toBeInTheDocument();
  });

  it("opens protected pages with a valid session", () => {
    saveSession(tokenExpiringIn(3600), USER);
    renderApp("/plants");

    expect(screen.getByRole("heading", { name: "Plants page" })).toBeInTheDocument();
  });

  it("clears an expired token and explains why on the sign-in screen", () => {
    saveSession(tokenExpiringIn(-60), USER);
    renderApp("/plants");

    expect(screen.getByRole("heading", { name: "Sign in" })).toBeInTheDocument();
    expect(expiredNotice()).toBeInTheDocument();
    expect(getToken()).toBeNull();
  });

  it("signs out automatically when the token expires", () => {
    vi.useFakeTimers();
    saveSession(tokenExpiringIn(60), USER);
    renderApp("/plants");
    expect(screen.getByRole("heading", { name: "Plants page" })).toBeInTheDocument();

    act(() => vi.advanceTimersByTime(61_000));

    expect(screen.getByRole("heading", { name: "Sign in" })).toBeInTheDocument();
    expect(expiredNotice()).toBeInTheDocument();
  });

  it("leaves the protected page when an API call ends the session with 401", () => {
    saveSession(tokenExpiringIn(3600), USER);
    renderApp("/plants");

    act(() => clearSession("expired"));

    expect(screen.getByRole("heading", { name: "Sign in" })).toBeInTheDocument();
    expect(expiredNotice()).toBeInTheDocument();
  });

  it("returns to the sign-in screen without the expiry notice after logout", () => {
    saveSession(tokenExpiringIn(3600), USER);
    renderApp("/plants");

    act(() => logout());

    expect(screen.getByRole("heading", { name: "Sign in" })).toBeInTheDocument();
    expect(expiredNotice()).not.toBeInTheDocument();
  });

  it("sends a signed-in user from the sign-in screen to the app", () => {
    saveSession(tokenExpiringIn(3600), USER);
    renderApp("/");

    expect(screen.getByRole("heading", { name: "Plants page" })).toBeInTheDocument();
  });
});
