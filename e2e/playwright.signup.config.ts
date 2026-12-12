import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  globalSetup: "./signup.setup.ts",
  testMatch: "signup.spec.ts",
  timeout: 60_000,
  forbidOnly: !!process.env.CI,
  use: {
    ...devices["Desktop Chrome"],
    serviceWorkers: "block",
    // Signup edit URLs contain credentials. Do not retain traces.
    trace: "off",
  },
});
