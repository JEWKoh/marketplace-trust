import { defineConfig, devices } from "@playwright/test";

// The web shell is started from its production build. Run `npm run build` in web/ first.
// Playwright runs in GitHub Actions only (SPEC.md section 11). .github/workflows/e2e.yml starts all seven services first.
// The "flows" project runs every flow spec. The "proof" project runs the 12 step proof script (SPEC.md section 23) on its own,
// one worker, in order, because step 10 stops the trust service.
// The "setup" project (auth.setup.ts) signs each seeded account in once and saves the session, because identity allows
// 5 sign-ins and 5 sign-ups per minute per client IP and every test runs from one IP (D-97). One worker keeps the sign-ups
// of the flows in order, so the one retry after a 429 in auth-helpers.ts is enough.
// Each project writes its failure output (trace, screenshot) to its own folder under tests/e2e/test-results, which e2e.yml uploads.
const origin = process.env.WEB_ORIGIN ?? "http://127.0.0.1:3000";

export default defineConfig({
  testDir: ".",
  fullyParallel: true,
  workers: 1,
  timeout: 150_000,
  reporter: [["list"]],
  use: { baseURL: origin, trace: "retain-on-failure", screenshot: "only-on-failure" },
  projects: [
    { name: "setup", testMatch: "auth.setup.ts", outputDir: "test-results/setup", use: { ...devices["Desktop Chrome"] } },
    {
      name: "flows",
      testMatch: "*.spec.ts",
      testIgnore: "proof-script.spec.ts",
      outputDir: "test-results/flows",
      dependencies: ["setup"],
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "proof",
      testMatch: "proof-script.spec.ts",
      fullyParallel: false,
      workers: 1,
      outputDir: "test-results/proof",
      dependencies: ["setup"],
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: "npm run start",
    cwd: "../../web",
    url: origin,
    reuseExistingServer: true,
    timeout: 60000,
  },
});
