import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";

// Talks to the real API to prepare each test. Every test creates its own users and plant, so it
// starts from a known state on any database (CI or local) and never needs stored credentials.

export const API_URL = (process.env.E2E_API_URL ?? "http://localhost:8080/api").replace(/\/$/, "");
// Container of the Mosquitto broker started by the labcontrol-api docker compose
const MQTT_CONTAINER = process.env.E2E_MQTT_CONTAINER ?? "labcontrol_mosquitto";
const MQTT_TOPIC = "lab/machine/metrics";

export interface TestUser {
  id: string;
  name: string;
  email: string;
  password: string;
  token: string;
}

export interface Point {
  x: number;
  y: number;
}

export async function call<T = unknown>(method: string, path: string, token?: string, body?: unknown) {
  const response = await fetch(`${API_URL}${path}`, {
    method,
    headers: {
      Accept: "application/json",
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { status: response.status, json: json as T };
}

async function expectOk<T>(promise: Promise<{ status: number; json: T }>, what: string): Promise<T> {
  const { status, json } = await promise;
  if (status < 200 || status >= 300) throw new Error(`${what} failed with ${status}: ${JSON.stringify(json)}`);
  return json;
}

// Synthetic, unique per run: e2e-<random>@example.test
export const newCredentials = () => {
  const id = randomUUID().slice(0, 12);
  return { name: `E2E User ${id}`, email: `e2e-${id}@example.test`, password: `E2e-${randomUUID()}-Aa1!` };
};

export async function createUser(): Promise<TestUser> {
  const credentials = newCredentials();
  await expectOk(call("POST", "/Auth/register", undefined, credentials), "register");
  const session = await expectOk(
    call<{ id: string; token: string }>("POST", "/Auth/login", undefined, {
      email: credentials.email,
      password: credentials.password,
    }),
    "login",
  );
  return { ...credentials, id: session.id, token: session.token };
}

export const createPlant = (user: TestUser, name = `E2E Plant ${randomUUID().slice(0, 8)}`) =>
  expectOk(
    call<{ id: string; name: string }>("POST", "/plants", user.token, {
      name,
      description: "Synthetic plant created by the end-to-end tests",
      widthUnits: 1000,
      heightUnits: 600,
      scale: 1,
    }),
    "create plant",
  );

export const createSector = (user: TestUser, plantId: string, name: string, points: Point[]) =>
  expectOk(
    call<{ id: string; name: string }>("POST", "/sectors", user.token, {
      plantId,
      name,
      type: "industrial",
      color: "#3B82F6",
      points: points.map((p) => ({ X: p.x, Y: p.y })),
      areaM2: 0,
    }),
    "create sector",
  );

export const createMachine = (user: TestUser, plantId: string, sectorId: string, name: string, at: Point) =>
  expectOk(
    call<{ id: string; name: string }>("POST", "/machines", user.token, {
      plantId,
      sectorId,
      name,
      model: "Synthetic E2E",
      posX: at.x,
      posY: at.y,
      status: "active",
    }),
    "create machine",
  );

// Removes what a test created; sectors, machines and events go with the plant
export const deletePlant = (user: TestUser, plantId: string) => call("DELETE", `/plants/${plantId}`, user.token);

// Publishes a reading exactly as a sensor would, through the broker
export function publishTelemetry(payload: Record<string, unknown>) {
  execFileSync("docker", ["exec", MQTT_CONTAINER, "mosquitto_pub", "-t", MQTT_TOPIC, "-m", JSON.stringify(payload)]);
}

// Waits until the API has turned a reading into an event
export async function waitForEvent<T extends { eventType: string; resolvedAt: string | null }>(
  user: TestUser,
  machineId: string,
  matches: (event: T) => boolean,
  timeoutMs = 30_000,
): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const { json } = await call<T[]>("GET", `/machine-events/machine/${machineId}`, user.token);
    const found = Array.isArray(json) ? json.find(matches) : undefined;
    if (found) return found;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(`No event for machine ${machineId} after ${timeoutMs} ms`);
}

// Opens the app with the user's session already stored, as after signing in
export const startSignedInAs = (page: Page, user: TestUser) =>
  page.addInitScript(
    ([token, stored]) => {
      localStorage.setItem("token", token);
      localStorage.setItem("user", stored);
    },
    [user.token, JSON.stringify({ id: user.id, name: user.name, email: user.email })],
  );
