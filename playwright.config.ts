import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.E2E_PORT ?? 3000);
const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${port}`;
const viewport = { width: 1440, height: 900 };

export default defineConfig({
  testDir: "./e2e",
  // Tests share the seeded demo database, so run them one at a time.
  workers: 1,
  fullyParallel: false,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL,
    viewport,
    trace: "retain-on-failure",
    video: process.env.E2E_VIDEO ? { mode: "on", size: viewport } : "off",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport } }],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: `pnpm start --port ${port}`,
        url: `${baseURL}/login`,
        reuseExistingServer: true,
        timeout: 120_000,
      },
});
