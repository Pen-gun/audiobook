import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  globalSetup: "./e2e/global-setup.ts",
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: "list",
  use: {
    // Set when the reused server runs on another address (see DEV_ORIGINS in .env.example).
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3001",
    trace: "on-first-retry",
  },
  webServer: {
    command: "pnpm dev",
    port: 3001,
    env: { NEXT_PUBLIC_E2E: "1" },
    // A reused dev server must have been started with NEXT_PUBLIC_E2E=1, otherwise the
    // e2e-fixtures routes 404. CI always starts its own.
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
  projects: [
    // Signs in the fixture users once and saves their sessions to e2e/.auth (gitignored).
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    {
      name: "chromium",
      testIgnore: /auth\.setup\.ts/,
      dependencies: ["setup"],
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } },
    },
    {
      name: "mobile",
      testIgnore: /auth\.setup\.ts/,
      dependencies: ["setup"],
      use: { ...devices["Pixel 7"] },
    },
  ],
});
