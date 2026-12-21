import { defineConfig, devices } from "@playwright/test";

// The web shell is started from its production build. Run `npm run build` in web/ first.
// Playwright runs in GitHub Actions only (SPEC.md section 11). .github/workflows/e2e.yml starts all seven services first.
// The "flows" project runs every flow spec. The "proof" project runs the 12 step proof script (SPEC.md section 23) on its own,
// one worker, in order, because step 10 stops the trust service.
const origin = process.env.WEB_ORIGIN ?? "http://127.0.0.1:3000";

export default defineConfig({
  testDir: ".",
  fullyParallel: true,
  reporter: [["list"]],
  use: { baseURL: origin, trace: "off" },
  projects: [
    { name: "flows", testMatch: "*.spec.ts", testIgnore: "proof-script.spec.ts", use: { ...devices["Desktop Chrome"] } },
    { name: "proof", testMatch: "proof-script.spec.ts", fullyParallel: false, workers: 1, use: { ...devices["Desktop Chrome"] } },
  ],
  webServer: {
    command: "npm run start",
    cwd: "../../web",
    url: origin,
    reuseExistingServer: true,
    timeout: 60000,
  },
});
