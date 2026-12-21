import fs from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { clickAndSettle, gotoWithRetry, waitForHydration } from "./page-helpers.js";

// Helpers for the proof script (SPEC.md section 23). Runs in GitHub Actions only (SPEC.md section 11).
export interface ProofStep {
  step: number;
  name: string;
  what: string;
}

export { password, signInSeeded, signUp, stamp } from "./auth-helpers.js";

/** The 12 steps in order, read from proof-steps.json, which scripts/check-readme-proof.mjs compares with SPEC.md section 23. */
export function proofSteps(): ProofStep[] {
  const file = path.join(test.info().project.testDir, "proof-steps.json");
  return JSON.parse(fs.readFileSync(file, "utf8")) as ProofStep[];
}

export function stepNamed(step: number): ProofStep {
  const found = proofSteps().find((candidate) => candidate.step === step);
  if (found === undefined) throw new Error(`proof-steps.json has no step ${step}`);
  return found;
}

/** One screenshot for a step, saved as tests/e2e/screenshots/<step name>.png. */
export async function proofShot(page: Page, step: number): Promise<void> {
  const directory = path.join(test.info().project.testDir, "screenshots");
  fs.mkdirSync(directory, { recursive: true });
  await page.screenshot({ path: path.join(directory, `${stepNamed(step).name}.png`), fullPage: true });
}

/** What the real models did. The run reports it and never forces a result (SPEC.md section 23). */
export function recordOutcome(step: number, outcome: string): void {
  const directory = path.join(test.info().project.testDir, "screenshots");
  fs.mkdirSync(directory, { recursive: true });
  const file = path.join(directory, "proof-report.json");
  const report: Record<string, string> = fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, "utf8")) as Record<string, string>) : {};
  report[stepNamed(step).name] = outcome;
  fs.writeFileSync(file, `${JSON.stringify(report, null, 2)}\n`);
  test.info().annotations.push({ type: `step ${step}`, description: outcome });
}

export async function addToCart(page: Page, search: string, title: string): Promise<void> {
  await gotoWithRetry(page, `/search?q=${encodeURIComponent(search)}`);
  await clickAndSettle(page, page.getByRole("link", { name: title }));
  // A click before React has attached to the button does nothing, so wait for that first (D-99).
  const add = page.getByRole("button", { name: "Add to cart" });
  await waitForHydration(add);
  await add.click();
}

export async function checkout(page: Page, fullName: string): Promise<void> {
  await gotoWithRetry(page, "/checkout");
  // The form state is client state: text typed before hydration is lost (D-99).
  await waitForHydration(page.getByRole("button", { name: "Place order" }));
  await page.getByLabel(/^Full name/).fill(fullName);
  await page.getByLabel(/^Address line/).fill("12 Demo Street");
  await page.getByLabel(/^City/).fill("Sampletown");
  await page.getByLabel(/^Postcode/).fill("10115");
  await page.getByLabel(/^Country/).fill("Demo Land");
  await page.getByRole("button", { name: "Place order" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /^Order \d+$/ })).toBeAttached();
}

export async function becomeSeller(page: Page): Promise<void> {
  await gotoWithRetry(page, "/become-seller");
  await waitForHydration(page.getByRole("button", { name: "Become a seller" }));
  await page.getByRole("button", { name: "Become a seller" }).click();
  // The click posts, then the page reloads at /become-seller (BecomeSellerPanel). Wait for that page, or the next goto aborts it.
  await expect(page.getByText("Your account is already a seller account.")).toBeAttached();
}

export async function createListing(page: Page, title: string, description: string): Promise<void> {
  await gotoWithRetry(page, "/sell");
  await waitForHydration(page.getByRole("button", { name: "Create listing" }));
  await page.getByLabel(/^Title/).fill(title);
  await page.getByLabel(/^Description/).fill(description);
  await page.getByLabel(/^Price/).fill("18.00");
  await page.getByLabel(/^Category/).selectOption("home");
  await page.getByRole("radio", { name: "Lamp" }).check();
  await page.getByRole("button", { name: "Create listing" }).click();
  await expect(page.getByText(/^Status: /)).toBeAttached();
}
