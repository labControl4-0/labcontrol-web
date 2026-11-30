import { defineConfig } from "@playwright/test";

// Two suites share this config:
//  - mocked:      the browser talks to an API simulated by the test (page.route). Needs nothing else running.
//  - integration: the browser talks to the real API (.NET + PostgreSQL + Mosquitto) at E2E_API_URL.
//
// Environment variables (all optional):
//  - BASE_URL     test a site that is already running or published; no local server is started
//  - E2E_API_URL  API the local build talks to (default http://localhost:8080/api)
//  - E2E_PORT     port of the local preview server (default 8082, allowed by the API's CORS)
const isCI = !!process.env.CI;
const port = Number(process.env.E2E_PORT ?? 8082);
const apiUrl = process.env.E2E_API_URL ?? "http://localhost:8080/api";
const baseURL = process.env.BASE_URL ?? `http://localhost:${port}`;

export default defineConfig({
  testDir: "./e2e",
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: isCI ? [["github"], ["html", { open: "never" }]] : [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    // Same window the screens are designed for: 1536x600 (1920x1080 at 125% scaling)
    viewport: { width: 1536, height: 600 },
    // Real Chrome on developer machines; the CI uses Playwright's own Chromium
    channel: isCI ? undefined : "chrome",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "mocked", testDir: "./e2e/mocked" },
    { name: "integration", testDir: "./e2e/integration", timeout: 60_000 },
  ],
  webServer: process.env.BASE_URL
    ? undefined
    : {
        command: `npx vite build --outDir dist-e2e && npx vite preview --outDir dist-e2e --port ${port} --strictPort`,
        env: { VITE_API_URL: apiUrl },
        url: baseURL,
        reuseExistingServer: !isCI,
        timeout: 180_000,
      },
});
