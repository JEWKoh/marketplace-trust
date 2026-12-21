import fs from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { retryAfterSeconds } from "./retry-after.js";
import { gotoWithRetry } from "./page-helpers.js";

// The one copy of the sign-up and sign-in helpers (D-97). Runs in GitHub Actions only (SPEC.md section 11).
// Identity allows 5 sign-ins and 5 sign-ups per minute per client IP (SPEC.md section 4) and this suite runs from one IP.
// So each seeded account signs in once per run (auth.setup.ts saves the session) and a 429 is waited out and retried once.
export const password = "a long enough password";
export const stamp = `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;

export const seededAccounts = [
  { email: "buyer1@example.test", name: "Bea Buyer" },
  { email: "buyer2@example.test", name: "Ben Buyer" },
  { email: "seller1@example.test", name: "Sana Seller" },
  { email: "moderator1@example.test", name: "Mia Moderator" },
] as const;

/** Where auth.setup.ts saves the signed in session of one seeded account (a gitignored folder). */
export function sessionFile(email: string): string {
  return path.join(test.info().project.testDir, ".auth", `${email.split("@")[0] ?? email}.json`);
}

/**
 * Clicks the submit button and waits for the answer of the web app. On a 429 it waits the Retry-After seconds
 * (60 s when the web app did not pass the header on) and clicks once more.
 * The test timeout in playwright.config.ts is long enough for one wait of the 60 s window. Any other answer is returned as it is.
 */
export async function submitWithRetry(page: Page, button: string, apiPath: "/api/sign-in" | "/api/sign-up"): Promise<void> {
  const submit = async (): Promise<{ status: number; retryAfter: string | null }> => {
    const answered = page.waitForResponse((response) => response.url().endsWith(apiPath) && response.request().method() === "POST");
    await page.getByRole("button", { name: button }).click();
    const response = await answered;
    return { status: response.status(), retryAfter: response.headers()["retry-after"] ?? null };
  };
  const first = await submit();
  if (first.status !== 429) return;
  const seconds = retryAfterSeconds(first.retryAfter);
  // A condition, not a fixed sleep (NF-TST-02): poll until the time named by Retry-After has passed.
  const notBefore = Date.now() + seconds * 1000;
  await expect.poll(() => Date.now() >= notBefore, { intervals: [1000], timeout: seconds * 1000 + 5_000 }).toBe(true);
  await submit();
}

export async function signUp(page: Page, name: string): Promise<void> {
  await gotoWithRetry(page, "/sign-up");
  await page.getByLabel(/^Name/).fill(name);
  await page.getByLabel(/^Email/).fill(`${name.toLowerCase().replace(/\W+/g, "-")}-${stamp}@example.test`);
  await page.getByLabel(/^Password/).fill(password);
  await submitWithRetry(page, "Create account", "/api/sign-up");
  await expect(page.getByText(`Signed in as ${name}`)).toBeAttached();
}

/** A real sign-in through the form. Only auth.setup.ts calls this, once per seeded account. */
export async function signInSeededWithForm(page: Page, email: string, name: string): Promise<void> {
  const seedPassword = process.env["SEED_PASSWORD"];
  if (seedPassword === undefined) throw new Error("SEED_PASSWORD is needed to sign in as a seeded account");
  await gotoWithRetry(page, "/sign-in");
  await page.getByLabel(/^Email/).fill(email);
  await page.getByLabel(/^Password/).fill(seedPassword);
  await submitWithRetry(page, "Sign in", "/api/sign-in");
  await expect(page.getByText(`Signed in as ${name}`)).toBeAttached();
}

/** Uses the session that auth.setup.ts saved for the seeded account. It does not call identity's sign-in. */
export async function signInSeeded(page: Page, email: string, name: string): Promise<void> {
  const file = sessionFile(email);
  if (!fs.existsSync(file)) throw new Error(`No saved session for ${email}. The "setup" project (auth.setup.ts) must run first.`);
  const saved = JSON.parse(fs.readFileSync(file, "utf8")) as { cookies: Parameters<ReturnType<Page["context"]>["addCookies"]>[0] };
  await page.context().addCookies(saved.cookies);
  await gotoWithRetry(page, "/");
  await expect(page.getByText(`Signed in as ${name}`)).toBeAttached();
}
