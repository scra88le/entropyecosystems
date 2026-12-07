import { defineConfig, devices } from "@playwright/test";

// Serves the production build. Run `npm run build` first.
const port = 4321;
const base = "/entropyecosystems/";

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: `http://localhost:${port}${base}`,
    trace: "off",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    // --ignore-lock keeps Astro 7's preview in the foreground, where Playwright can manage it,
    // instead of handing over to a background server it may start under automation.
    command: `npx astro preview --port ${port} --ignore-lock`,
    url: `http://localhost:${port}${base}`,
    reuseExistingServer: !process.env.CI,
  },
});
