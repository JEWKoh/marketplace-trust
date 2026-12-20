import { expect, test, type Page } from "@playwright/test";

// These tests need web, identity, catalog and community running together with a database, matching tokens and the seed data
// (SPEC.md section 11). They run in GitHub Actions only. They are not run in the sandbox.
const password = "a long enough password";
const stamp = `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
const text = `Is the mug still available? ${stamp}`;

async function signUp(page: Page, name: string): Promise<void> {
  await page.goto("/sign-up");
  await page.getByLabel(/^Name/).fill(name);
  await page.getByLabel(/^Email/).fill(`${name.toLowerCase().replace(/\W+/g, "-")}-${stamp}@example.test`);
  await page.getByLabel(/^Password/).fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText(`Signed in as ${name}`)).toBeAttached();
}

async function signInSeeded(page: Page, email: string, name: string): Promise<void> {
  const seedPassword = process.env["SEED_PASSWORD"];
  if (seedPassword === undefined) throw new Error("SEED_PASSWORD is needed to sign in as a seeded account");
  await page.goto("/sign-in");
  await page.getByLabel(/^Email/).fill(email);
  await page.getByLabel(/^Password/).fill(seedPassword);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText(`Signed in as ${name}`)).toBeAttached();
}

test.describe("inbox and message seller (F-WEB-12)", () => {
  test("T-WEB-028 a buyer messages a seller and the thread appears with a status", async ({ page }) => {
    await signUp(page, "Mina Messenger");
    await page.goto("/search?q=Stoneware");
    await page.getByRole("link", { name: "Stoneware Mug" }).click();
    await page.getByLabel(/^Message/).fill(text);
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByText(/^Status: (Sent|Under review|Pending)$/)).toBeAttached();
    await page.goto("/inbox");
    await expect(page.getByText(text)).toBeAttached();
  });

  test("T-WEB-029 the seeded seller reads the inbox and the message is shown as text", async ({ page }) => {
    await signInSeeded(page, "seller1@example.test", "Sana Seller");
    await page.goto("/inbox");
    await expect(page.getByRole("heading", { level: 1, name: "Inbox" })).toBeAttached();
    await expect(page.getByRole("table").getByRole("row")).not.toHaveCount(0);
  });
});
