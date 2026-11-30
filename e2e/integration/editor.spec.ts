import { expect, test, type Page } from "@playwright/test";
import { call, createPlant, createUser, deletePlant, startSignedInAs, type Point, type TestUser } from "./backend";

// Floor plan editor against the real API, on an empty plant of its own (1000 x 600 plan units).
// Covers creating a sector and a machine, dragging the machine (DEBT-03), a failed save with
// Retry, an invalid drop, reload and deleting with confirmation.

let user: TestUser;
let plant: { id: string; name: string };

interface ApiSector {
  id: string;
  name: string;
  pointsJson: string;
}
interface ApiMachine {
  id: string;
  name: string;
  model: string;
  sectorId: string | null;
  posX: number;
  posY: number;
}

const sectors = async () => (await call<ApiSector[]>("GET", `/sectors/plant/${plant.id}`, user.token)).json;
const machines = async () => (await call<ApiMachine[]>("GET", `/machines/plant/${plant.id}`, user.token)).json;

// The canvas fits the plan to the window, so plan coordinates are converted with the
// transform of its first <g>: translate(tx,ty) scale(s)
async function toScreen(page: Page, at: Point) {
  return page.evaluate(({ x, y }) => {
    const transform = document.querySelector("[data-testid=floor-plan-canvas] > g")?.getAttribute("transform") ?? "";
    const [, tx, ty, s] = (transform.match(/translate\(([^,]+),([^)]+)\) scale\(([^)]+)\)/) ?? []).map(Number);
    return { x: x * s + tx, y: y * s + ty };
  }, at);
}

async function clickPlan(page: Page, at: Point) {
  const p = await toScreen(page, at);
  await page.mouse.click(p.x, p.y);
}

async function dragPlan(page: Page, from: Point, to: Point) {
  const a = await toScreen(page, from);
  const b = await toScreen(page, to);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 12 });
  await page.mouse.up();
}

const saveStatus = (page: Page) => page.locator("[role=status][aria-live=polite]");
const machineOnPlan = (page: Page, id: string) => page.locator(`[data-machine-id="${id}"]`);

test.beforeAll(async () => {
  user = await createUser();
  plant = await createPlant(user);
});

test.afterAll(async () => {
  if (plant) await deletePlant(user, plant.id);
});

test("floor plan editor: create, drag, recover from a failed save, reload and delete", async ({ page }) => {
  await startSignedInAs(page, user);
  await page.goto(`/plants/${plant.id}/blueprint`);
  await expect(page.getByTestId("floor-plan-canvas")).toBeVisible();
  await expect(saveStatus(page)).toContainText("All changes saved");

  // No page scroll in the 1536x600 window the screens are designed for
  const scroll = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
  expect(scroll).toBe(0);

  await test.step("draw a rectangular sector and name it", async () => {
    await page.keyboard.press("s");
    await dragPlan(page, { x: 200, y: 200 }, { x: 500, y: 400 });
    const dialog = page.getByRole("dialog", { name: "New sector" });
    await expect(dialog).toBeVisible();
    await dialog.getByLabel("Sector name").fill("E2E Bay");
    await dialog.getByRole("button", { name: "Create" }).click();
    await expect(dialog).toBeHidden();

    const [bay] = await sectors();
    expect(bay.name).toBe("E2E Bay");
    expect(JSON.parse(bay.pointsJson)).toHaveLength(4);
  });

  await test.step("a machine outside every sector is refused; inside, it is saved with its sector", async () => {
    await page.keyboard.press("m");
    await clickPlan(page, { x: 800, y: 300 });
    await expect(page.getByText("Place the machine inside a sector")).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);

    await clickPlan(page, { x: 300, y: 300 });
    const dialog = page.getByRole("dialog", { name: "Add machine" });
    await expect(dialog).toContainText("Sector: E2E Bay");
    await dialog.getByLabel("Name").fill("E2E-01");
    await dialog.getByLabel("Model").fill("Synthetic E2E");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog).toBeHidden();

    const [bay] = await sectors();
    await expect.poll(machines).toEqual([expect.objectContaining({ name: "E2E-01", sectorId: bay.id, posX: 300, posY: 300 })]);
  });

  const [machine] = await machines();

  await test.step("dragging the machine saves its new position and keeps its other fields (DEBT-03)", async () => {
    await page.keyboard.press("v");
    await dragPlan(page, { x: 300, y: 300 }, { x: 420, y: 300 });
    await expect(saveStatus(page)).toContainText("All changes saved");
    await expect.poll(machines).toEqual([expect.objectContaining({ id: machine.id, posX: 420, posY: 300, model: "Synthetic E2E" })]);
  });

  await test.step("a move the API fails to save stays on screen and Retry saves it", async () => {
    await page.route(
      "**/api/machines/*",
      (route) => (route.request().method() === "PUT" ? route.fulfill({ status: 500, body: "" }) : route.fallback()),
      { times: 1 },
    );
    await dragPlan(page, { x: 420, y: 300 }, { x: 260, y: 300 });
    await expect(saveStatus(page)).toContainText("1 change not saved");
    await expect(machineOnPlan(page, machine.id)).toHaveAttribute("transform", "translate(260,300)");

    await page.getByRole("button", { name: "Retry" }).click();
    await expect(saveStatus(page)).toContainText("All changes saved");
    await expect.poll(async () => (await machines())[0].posX).toBe(260);
  });

  await test.step("dropping the machine outside a sector puts it back", async () => {
    await dragPlan(page, { x: 260, y: 300 }, { x: 800, y: 300 });
    await expect(machineOnPlan(page, machine.id)).toHaveAttribute("transform", "translate(260,300)");
    expect((await machines())[0].posX).toBe(260);
  });

  await test.step("after a reload the sector and the machine are where they were saved", async () => {
    await page.reload();
    await expect(machineOnPlan(page, machine.id)).toHaveAttribute("transform", "translate(260,300)");
    await expect(page.getByTestId("floor-plan-canvas").getByText("E2E Bay")).toBeVisible();
  });

  await test.step("deleting the sector asks first, names its machine, and removes both", async () => {
    await page.keyboard.press("Escape");
    await clickPlan(page, { x: 450, y: 380 });
    await page.getByRole("button", { name: "Delete sector E2E Bay" }).click();
    const confirm = page.getByRole("alertdialog");
    await expect(confirm).toContainText('Delete sector "E2E Bay" and its 1 machine?');
    await expect(confirm).toContainText("E2E-01");
    await confirm.getByRole("button", { name: "Delete sector" }).click();

    await expect(saveStatus(page)).toContainText("All changes saved");
    await expect.poll(sectors).toEqual([]);
    await expect.poll(machines).toEqual([]);
  });
});
