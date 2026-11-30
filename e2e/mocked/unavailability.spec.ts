import { expect, test } from "@playwright/test";
import { MACHINE, PLANT, SUMMARY, USER, emptyMetrics, fail, mockApi, ok, startSignedIn, type Reply } from "./mockApi";

// Network and server errors are retried twice (after 1 s and 2 s) before a screen gives up
const AFTER_RETRIES = { timeout: 10_000 };

test.describe("backend unavailable (simulated API)", () => {
  test("signing in while the API is unreachable explains it is a connection problem", async ({ page }) => {
    await mockApi(page, { "POST /Auth/login": "offline" });

    await page.goto("/");
    await page.getByLabel("Email").fill(USER.email);
    await page.getByLabel("Password", { exact: true }).fill("synthetic-password");
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page.getByText("Could not reach the server. Check your connection.")).toBeVisible();
    await expect(page.getByText(/Invalid email or password/)).toHaveCount(0);
  });

  test("the dashboard says the API is down and recovers with Try again", async ({ page }) => {
    let plants: Reply = "offline";
    await startSignedIn(page);
    await mockApi(page, {
      "GET /plants": () => plants,
      "GET /dashboard/plants/*/summary": ok(SUMMARY),
      "GET /dashboard/metrics/aggregated": ok(emptyMetrics()),
      "GET /machines/plant/*": ok([MACHINE]),
      "GET /machine-events/machine/*": ok([]),
    });

    await page.goto("/dashboard");
    await expect(page.getByText("Could not load your plants")).toBeVisible(AFTER_RETRIES);
    await expect(page.getByText("Could not reach the server. Check your connection.")).toBeVisible();

    plants = ok([PLANT]);
    await page.getByRole("button", { name: "Try again" }).click();

    await expect(page.getByText("Could not load your plants")).toHaveCount(0);
    await expect(page.getByText(PLANT.name).first()).toBeVisible();
  });

  test("the alert centre reports a server error instead of an empty list", async ({ page }) => {
    await startSignedIn(page);
    await mockApi(page, {
      "GET /plants": ok([PLANT]),
      "GET /machines/plant/*": fail(500, { message: "Internal error" }),
      "GET /dashboard/plants/*/summary": ok(SUMMARY),
    });

    await page.goto(`/alerts?plant=${PLANT.id}`);

    await expect(page.getByText("Could not load the alerts")).toBeVisible(AFTER_RETRIES);
    await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
    // The raw server error never reaches the screen
    await expect(page.getByText("Internal error")).toHaveCount(0);
  });

  test("the floor plan editor does not open an editable canvas when the API is down", async ({ page }) => {
    await startSignedIn(page);
    await mockApi(page, {
      "GET /plants/*": "offline",
      "GET /sectors/plant/*": "offline",
      "GET /machines/plant/*": "offline",
      "GET /machine-events/machine/*": "offline",
      "GET /dashboard/plants/*/summary": "offline",
    });

    await page.goto(`/plants/${PLANT.id}/blueprint`);

    await expect(page.getByRole("heading", { name: "Could not open this floor plan" })).toBeVisible(AFTER_RETRIES);
    await expect(page.getByTestId("floor-plan-canvas")).toHaveCount(0);
  });
});
