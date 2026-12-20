import { defineConfig, devices } from "@playwright/test";

// The web shell is started from its production build. Run `npm run build` in web/ first.
// Playwright runs in GitHub Actions only (SPEC.md section 11). Part 9 adds e2e.yml and the other services.
const origin = process.env.WEB_ORIGIN ?? "http://127.0.0.1:3000";

export default defineConfig({
  testDir: ".",
  testMatch: "*.spec.ts",
  fullyParallel: true,
  reporter: [["list"]],
  use: { baseURL: origin, trace: "off" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npm run start",
    cwd: "../../web",
    url: origin,
    reuseExistingServer: true,
    timeout: 60000,
  },
});
