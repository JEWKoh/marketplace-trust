import fs from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

// Helpers for the proof script (SPEC.md section 23). Runs in GitHub Actions only (SPEC.md section 11).
export interface ProofStep {
  step: number;
  name: string;
  what: string;
}

export const password = "a long enough password";
export const stamp = `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;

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

export async function signUp(page: Page, name: string): Promise<void> {
  await page.goto("/sign-up");
  await page.getByLabel(/^Name/).fill(name);
  await page.getByLabel(/^Email/).fill(`${name.toLowerCase().replace(/\W+/g, "-")}-${stamp}@example.test`);
  await page.getByLabel(/^Password/).fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText(`Signed in as ${name}`)).toBeAttached();
}

export async function signInSeeded(page: Page, email: string, name: string): Promise<void> {
  const seedPassword = process.env["SEED_PASSWORD"];
  if (seedPassword === undefined) throw new Error("SEED_PASSWORD is needed to sign in as a seeded account");
  await page.goto("/sign-in");
  await page.getByLabel(/^Email/).fill(email);
  await page.getByLabel(/^Password/).fill(seedPassword);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText(`Signed in as ${name}`)).toBeAttached();
}

export async function addToCart(page: Page, search: string, title: string): Promise<void> {
  await page.goto(`/search?q=${encodeURIComponent(search)}`);
  await page.getByRole("link", { name: title }).click();
  await page.getByRole("button", { name: "Add to cart" }).click();
}

export async function checkout(page: Page, fullName: string): Promise<void> {
  await page.goto("/checkout");
  await page.getByLabel(/^Full name/).fill(fullName);
  await page.getByLabel(/^Address line/).fill("12 Demo Street");
  await page.getByLabel(/^City/).fill("Sampletown");
  await page.getByLabel(/^Postcode/).fill("10115");
  await page.getByLabel(/^Country/).fill("Demo Land");
  await page.getByRole("button", { name: "Place order" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /^Order \d+$/ })).toBeAttached();
}

export async function becomeSeller(page: Page): Promise<void> {
  await page.goto("/become-seller");
  await page.getByRole("button", { name: "Become a seller" }).click();
}

export async function createListing(page: Page, title: string, description: string): Promise<void> {
  await page.goto("/sell");
  await page.getByLabel(/^Title/).fill(title);
  await page.getByLabel(/^Description/).fill(description);
  await page.getByLabel(/^Price/).fill("18.00");
  await page.getByLabel(/^Category/).selectOption("home");
  await page.getByRole("radio", { name: "Lamp" }).check();
  await page.getByRole("button", { name: "Create listing" }).click();
  await expect(page.getByText(/^Status: /)).toBeAttached();
}
