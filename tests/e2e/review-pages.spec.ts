import { expect, test, type Page } from "@playwright/test";

// These tests need web, identity, catalog, orders and community running together with a database, matching tokens and the
// seed data (SPEC.md section 11). They run in GitHub Actions only. They are not run in the sandbox.
const password = "a long enough password";
const stamp = `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;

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

test.describe("reviews, sentiment and the seller trend (F-WEB-17..F-WEB-19)", () => {
  test("T-WEB-039 a product with seeded reviews shows the share positive with the number of reviews", async ({ page }) => {
    await page.goto("/search?q=Stoneware");
    await page.getByRole("link", { name: "Stoneware Mug" }).click();
    await expect(page.getByRole("heading", { level: 2, name: "Reviews" })).toBeAttached();
    await expect(page.getByText(/^Share positive: \d+%/)).toBeAttached();
    await expect(page.getByText(/\(\d+ reviews?\)/)).toBeAttached();
  });

  test("T-WEB-042 a seeded buyer with a confirmed order and no review of the scarf sees the review form", async ({ page }) => {
    await signInSeeded(page, "buyer1@example.test", "Bea Buyer");
    await page.goto("/search?q=Scarf");
    await page.getByRole("link", { name: "Wool Scarf" }).click();
    await expect(page.getByRole("heading", { level: 2, name: "Write a review" })).toBeAttached();
    await expect(page.getByRole("button", { name: "Send review" })).toBeAttached();
  });

  test("T-WEB-043 a new buyer without an order sees a reason and no form", async ({ page }) => {
    await signUp(page, "Nora NoOrder");
    await page.goto("/search?q=Stoneware");
    await page.getByRole("link", { name: "Stoneware Mug" }).click();
    await expect(page.getByText("Only buyers with a confirmed order can review this item.")).toBeAttached();
    await expect(page.getByRole("button", { name: "Send review" })).toHaveCount(0);
  });

  test("T-WEB-045 the seeded seller sees a table of 8 weeks on the dashboard", async ({ page }) => {
    await signInSeeded(page, "seller1@example.test", "Sana Seller");
    await page.goto("/dashboard");
    const table = page.getByRole("table", { name: "Positive share by week" });
    await expect(table).toBeAttached();
    await expect(table.getByRole("row")).toHaveCount(9);
  });
});
