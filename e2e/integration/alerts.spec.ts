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
  waitForEvent,
  type TestUser,
} from "./backend";

// Telemetry (MQTT) -> API -> web: a reading above the limit becomes an alert the web shows
// with the same id the mobile app reads, and resolving it in the web resolves it in the API.

interface ApiEvent {
  id: string;
  eventType: string;
  message: string;
  resolvedAt: string | null;
}

let owner: TestUser;
let other: TestUser;
let plant: { id: string; name: string };
let machine: { id: string; name: string };

test.beforeAll(async () => {
  [owner, other] = await Promise.all([createUser(), createUser()]);
  plant = await createPlant(owner);
  const sector = await createSector(owner, plant.id, "E2E Alerts Bay", [
    { x: 100, y: 100 },
    { x: 400, y: 100 },
    { x: 400, y: 300 },
    { x: 100, y: 300 },
  ]);
  machine = await createMachine(owner, plant.id, sector.id, "E2E-ALR-01", { x: 200, y: 200 });
});

test.afterAll(async () => {
  if (plant) await deletePlant(owner, plant.id);
});

test("a reading above the limit becomes an alert the owner sees and resolves in the web", async ({ page }) => {
  // Unique reading per run, e.g. 93.4 °C (limit 80 °C)
  const temperature = (90 + (Date.now() % 90) / 10).toFixed(1);
  publishTelemetry({ machineId: machine.id, temperature: Number(temperature), messageId: `e2e-${Date.now()}` });
  const event = await waitForEvent<ApiEvent>(
    owner,
    machine.id,
    (e) => e.eventType === "ALERTA_TEMPERATURA" && e.message.includes(temperature) && !e.resolvedAt,
  );

  await startSignedInAs(page, owner);
  await page.goto(`/alerts?plant=${plant.id}`);

  const row = page.locator(`[data-event-id="${event.id}"]`);
  await expect(row).toContainText("Temperature above limit");
  await expect(row).toContainText(`${temperature}°C`);
  await expect(row).toContainText("limit 80°C");
  await expect(row).toContainText("Telemetry (MQTT)");
  await expect(row).toContainText(`ID ${event.id.slice(0, 8)}`);

  await test.step("another user can neither read nor resolve it", async () => {
    const list = await call<ApiEvent[]>("GET", `/machine-events/machine/${machine.id}`, other.token);
    if (list.status < 400) expect(list.json).toEqual([]);
    await call("PATCH", `/machine-events/${event.id}/resolve`, other.token);
    const stillOpen = (await call<ApiEvent[]>("GET", `/machine-events/machine/${machine.id}`, owner.token)).json;
    expect(stillOpen.find((e) => e.id === event.id)?.resolvedAt).toBeNull();
  });

  await test.step("resolving asks first, leaves the open list and is saved in the API", async () => {
    await row.getByRole("button", { name: /^Resolve/ }).click();
    const confirm = page.getByRole("alertdialog");
    await expect(confirm).toContainText(machine.name);
    await confirm.getByRole("button", { name: "Resolve alert" }).click();

    await expect(row).toHaveCount(0);
    await expect
      .poll(async () => {
        const events = (await call<ApiEvent[]>("GET", `/machine-events/machine/${machine.id}`, owner.token)).json;
        return events.find((e) => e.id === event.id)?.resolvedAt ?? null;
      })
      .not.toBeNull();
  });

  await test.step("the machine page shows the reading that raised the alert", async () => {
    await page.goto(`/plants/${plant.id}/machines/${machine.id}`);
    await expect(page.getByRole("heading", { name: new RegExp(machine.name) })).toBeVisible();
    await expect(page.locator('section[aria-labelledby="readings-heading"]')).toContainText(temperature);
  });
});
