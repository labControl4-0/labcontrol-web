import { expect, test } from "@playwright/test";
import { newCredentials } from "./backend";

test.describe("sign-up, sign-in and sign-out (real API)", () => {
  test("a new user signs up, signs in, reaches a protected page and signs out", async ({ page }) => {
    const user = newCredentials();

    await page.goto("/register");
    await page.getByLabel("Name").fill(user.name);
    await page.getByLabel("Email").fill(user.email);
    await page.getByLabel("Password", { exact: true }).fill(user.password);
    await page.getByRole("button", { name: "Create account" }).click();

    // The API answers sign-up without a token: the user signs in next
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
    await page.getByLabel("Email").fill(user.email);
    await page.getByLabel("Password", { exact: true }).fill(user.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/plants$/);

    await page.getByRole("button", { name: "Account menu" }).click();
    await expect(page.getByText(user.email)).toBeVisible();
    await page.getByRole("menuitem", { name: "Sign out" }).click();
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();

    // Signed out, a protected page sends the user back to sign-in
    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  });

  test("the API refuses a wrong password and the web says so", async ({ page }) => {
    const user = newCredentials();

    await page.goto("/");
    await page.getByLabel("Email").fill(user.email);
    await page.getByLabel("Password", { exact: true }).fill(user.password);
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page.getByText("Invalid email or password. Check your details and try again.")).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("token"))).toBeNull();
  });
});
