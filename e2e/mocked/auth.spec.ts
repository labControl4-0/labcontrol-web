import { expect, test } from "@playwright/test";
import { PLANT, USER, fail, fakeToken, mockApi, ok, startSignedIn } from "./mockApi";

test.describe("sign-in and session (simulated API)", () => {
  test("signing in opens the plants list", async ({ page }) => {
    await mockApi(page, {
      "POST /Auth/login": ok({ ...USER, token: fakeToken() }),
      "GET /plants": ok([PLANT]),
    });

    await page.goto("/");
    await page.getByLabel("Email").fill(USER.email);
    await page.getByLabel("Password", { exact: true }).fill("synthetic-password");
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page).toHaveURL(/\/plants$/);
    await expect(page.getByRole("heading", { name: PLANT.name })).toBeVisible();
  });

  test("wrong credentials keep the user on the sign-in screen with a reason", async ({ page }) => {
    await mockApi(page, { "POST /Auth/login": fail(401, { message: "Invalid credentials" }) });

    await page.goto("/");
    await page.getByLabel("Email").fill(USER.email);
    await page.getByLabel("Password", { exact: true }).fill("wrong-password");
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page.getByText("Invalid email or password. Check your details and try again.")).toBeVisible();
    await expect(page).toHaveURL(/\/$/);
  });

  test("a protected page without a session goes to sign-in and comes back after it", async ({ page }) => {
    await mockApi(page, {
      "POST /Auth/login": ok({ ...USER, token: fakeToken() }),
      "GET /plants": ok([]),
    });

    await page.goto("/alerts");
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();

    await page.getByLabel("Email").fill(USER.email);
    await page.getByLabel("Password", { exact: true }).fill("synthetic-password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/alerts$/);
  });

  test("a session the API no longer accepts sends the user to sign-in with a notice", async ({ page }) => {
    await startSignedIn(page);
    await mockApi(page, { "GET /plants": fail(401, { message: "Token expired" }) });

    await page.goto("/plants");

    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
    await expect(page.getByText("Your session has expired. Please sign in again.")).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("token"))).toBeNull();
  });
});
