import { expect, test } from "@playwright/test";
import {
  call,
  createMachine,
  createPlant,
  createSector,
  createUser,
  deletePlant,
  publishTelemetry,
  startSignedInAs,
  type TestUser,
} from "./backend";

// Two users: "owner" has a plant with a sector and a machine, "other" has nothing.
// What the owner creates must stay invisible and untouchable for the other user.
let owner: TestUser;
let other: TestUser;
let plant: { id: string; name: string };
let machine: { id: string; name: string };

test.beforeAll(async () => {
  [owner, other] = await Promise.all([createUser(), createUser()]);
  plant = await createPlant(owner);
  const sector = await createSector(owner, plant.id, "E2E Isolation Bay", [
    { x: 100, y: 100 },
    { x: 400, y: 100 },
    { x: 400, y: 300 },
    { x: 100, y: 300 },
  ]);
  machine = await createMachine(owner, plant.id, sector.id, "E2E-ISO-01", { x: 200, y: 200 });
});

test.afterAll(async () => {
  if (plant) await deletePlant(owner, plant.id);
});

test.describe("isolation between users (real API)", () => {
  test("the other user's screens never show the owner's plant", async ({ page }) => {
    await startSignedInAs(page, other);

    await page.goto("/plants");
    await expect(page.getByRole("button", { name: "Account menu" })).toBeVisible();
    await expect(page.getByText(plant.name)).toHaveCount(0);

    await page.goto(`/plants/${plant.id}/blueprint`);
    await expect(page.getByRole("heading", { name: "Could not open this floor plan" })).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId("floor-plan-canvas")).toHaveCount(0);
    await expect(page.getByText(machine.name)).toHaveCount(0);

    await page.goto(`/alerts?plant=${plant.id}`);
    await expect(page.getByRole("heading", { name: "Alerts" })).toBeVisible();
    await expect(page.getByText(machine.name)).toHaveCount(0);
  });

  // What matters is that nothing leaks and nothing changes. The status code is the backend's
  // business: today it answers 404, 500 or even 204 (a silent no-op) depending on the route.
  test("the API gives the other user none of the owner's data", async () => {
    const reads = await Promise.all([
      call("GET", `/plants/${plant.id}`, other.token),
      call("GET", `/sectors/plant/${plant.id}`, other.token),
      call("GET", `/machines/plant/${plant.id}`, other.token),
      call("GET", `/machine-events/machine/${machine.id}`, other.token),
      call("GET", `/dashboard/plants/${plant.id}/summary`, other.token),
    ]);
    for (const read of reads) {
      if (read.status < 400) expect(read.json).toEqual([]);
      expect(JSON.stringify(read.json)).not.toContain(machine.name);
      expect(JSON.stringify(read.json)).not.toContain(plant.name);
    }
  });

  test("the other user's edits and deletions change nothing of the owner's", async () => {
    await Promise.all([
      call("PUT", `/plants/${plant.id}`, other.token, { name: "Taken over", description: "", widthUnits: 10, heightUnits: 10, scale: 1 }),
      call("PUT", `/machines/${machine.id}`, other.token, { name: "Taken over", model: "", posX: 0, posY: 0, status: "active", sectorId: null }),
      call("DELETE", `/machines/${machine.id}`, other.token),
      call("DELETE", `/plants/${plant.id}`, other.token),
    ]);

    const plantNow = await call<{ name: string; widthUnits: number }>("GET", `/plants/${plant.id}`, owner.token);
    const machinesNow = await call<{ id: string; name: string; posX: number }[]>("GET", `/machines/plant/${plant.id}`, owner.token);
    expect(plantNow.status).toBe(200);
    expect(plantNow.json).toEqual(expect.objectContaining({ name: plant.name, widthUnits: 1000 }));
    expect(machinesNow.json).toEqual([expect.objectContaining({ id: machine.id, name: machine.name, posX: 200 })]);
  });

  test("the other user cannot read the owner's machine readings", async () => {
    // Known backend defect, confirmed by the pentest: /machine-metrics does not check the owner.
    // Tracked in labcontrol-api#71 (BE-05). When it is fixed this test passes, Playwright reports
    // the unexpected pass, and this line must be removed.
    test.fail(true, "labcontrol-api#71: /machine-metrics returns another user's readings");

    publishTelemetry({ machineId: machine.id, temperature: 55.5, messageId: `e2e-iso-${Date.now()}` });
    await expect
      .poll(async () => (await call<unknown[]>("GET", `/machine-metrics/machine/${machine.id}`, owner.token)).json.length, {
        timeout: 15_000,
      })
      .toBeGreaterThan(0);

    const read = await call<unknown[]>("GET", `/machine-metrics/machine/${machine.id}`, other.token);
    if (read.status < 400) expect(read.json).toEqual([]);
  });
});
