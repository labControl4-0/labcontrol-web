import type { Page, Request } from "@playwright/test";

// Simulated API for the "mocked" suite: every request to /api/** is answered here, so the web is
// tested on its own, including answers that are hard to get from a real backend (offline, 500, 401).
// Shapes follow the real API (see src/interfaces) and use synthetic data only.

export type Reply = { status: number; body?: unknown } | "offline";
type Handler = Reply | ((request: Request) => Reply);

export const ok = (body: unknown): Reply => ({ status: 200, body });
export const fail = (status: number, body: unknown = ""): Reply => ({ status, body });

export const USER = { id: "00000000-0000-4000-8000-000000000001", name: "Synthetic User", email: "user@example.test" };

export const PLANT = {
  id: "00000000-0000-4000-8000-0000000000a1",
  name: "Synthetic Plant",
  description: "Synthetic plant for automated tests",
  widthUnits: 1000,
  heightUnits: 600,
  scale: 1,
};

export const MACHINE = {
  id: "00000000-0000-4000-8000-0000000000b1",
  plantId: PLANT.id,
  sectorId: null,
  name: "CNC-01",
  model: "Synthetic",
  posX: 100,
  posY: 100,
  status: "active",
};

export const SUMMARY = {
  plantId: PLANT.id,
  plantName: PLANT.name,
  totalMachines: 1,
  activeMachines: 1,
  alertMachines: 0,
  offlineMachines: 0,
  openEventsCount: 0,
  averageTemperature: 61.5,
  averageVibration: 2.1,
  totalEnergyAccumulated: 42,
  averagePower: 0.8,
};

export const emptyMetrics = () => ({
  plantId: PLANT.id,
  machineId: null,
  startDate: new Date(Date.now() - 86_400_000).toISOString(),
  endDate: new Date().toISOString(),
  interval: "hour",
  series: [],
});

// A JWT the web can read (it only decodes the payload; the signature is the API's business)
export const fakeToken = (expiresInSeconds = 3600) => {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const payload = { sub: USER.id, email: USER.email, exp: Math.floor(Date.now() / 1000) + expiresInSeconds };
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode(payload)}.synthetic-signature`;
};

// Starts the page with a stored session, as if the user had signed in before
export const startSignedIn = (page: Page) =>
  page.addInitScript(
    ([token, user]) => {
      localStorage.setItem("token", token);
      localStorage.setItem("user", user);
    },
    [fakeToken(), JSON.stringify(USER)],
  );

// "GET /plants/*" matches one path segment per "*"; paths are compared without case (/Auth/login)
const toRegExp = (pattern: string) =>
  new RegExp(`^${pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[^/]+")}$`, "i");

export async function mockApi(page: Page, routes: Record<string, Handler>) {
  const table = Object.entries(routes).map(([pattern, handler]) => ({ regexp: toRegExp(pattern), handler }));
  const unmocked: string[] = [];

  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^.*?\/api(?=\/)/, "");
    const key = `${request.method()} ${path}`;
    const match = table.find((entry) => entry.regexp.test(key));

    if (!match) {
      unmocked.push(key);
      return route.fulfill({ status: 404, json: { message: `No simulated answer for ${key}` } });
    }

    const reply = typeof match.handler === "function" ? match.handler(request) : match.handler;
    if (reply === "offline") return route.abort("internetdisconnected");
    return route.fulfill({ status: reply.status, json: reply.body ?? "" });
  });

  return { unmocked };
}
