import { expect, test, type Page } from "@playwright/test";

// These tests need web, identity, catalog and orders running together with a database, matching tokens and the seed data
// (SPEC.md section 11). They run in GitHub Actions only, from Part 9 on. They are not run in the Part 4 sandbox.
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

async function addMugToCart(page: Page): Promise<void> {
  await page.goto("/search?q=Stoneware");
  await page.getByRole("link", { name: "Stoneware Mug" }).click();
  await page.getByRole("button", { name: "Add to cart" }).click();
}

test.describe("cart, checkout and orders (F-WEB-13..F-WEB-16)", () => {
  test("T-WEB-031 adding a product shows 1 in the header", async ({ page }) => {
    await addMugToCart(page);
    await expect(page.getByRole("link", { name: "Cart, 1 item" })).toBeAttached();
  });

  test("T-WEB-034 a buyer checks out with the demo payment and sees the order number and status", async ({ page }) => {
    await signUp(page, "Cleo Checkout");
    await addMugToCart(page);
    await page.getByRole("link", { name: /^Cart, 1 item/ }).click();
    await expect(page.getByText("Stoneware Mug")).toBeAttached();
    await page.getByRole("link", { name: "Checkout" }).click();
    await expect(page.getByText("Demo payment, no card needed")).toBeAttached();
    await page.getByLabel(/^Full name/).fill("Cleo Checkout");
    await page.getByLabel(/^Address line/).fill("12 Demo Street");
    await page.getByLabel(/^City/).fill("Sampletown");
    await page.getByLabel(/^Postcode/).fill("10115");
    await page.getByLabel(/^Country/).fill("Demo Land");
    await page.getByRole("button", { name: "Place order" }).click();
    await expect(page.getByRole("heading", { level: 1, name: /^Order \d+$/ })).toBeAttached();
    await expect(page.getByText(/^Status: (Confirmed|Under review|Pending)$/)).toBeAttached();
  });

  test("T-WEB-036 a seeded buyer sees the seeded orders in the history", async ({ page }) => {
    await signInSeeded(page, "buyer1@example.test", "Bea Buyer");
    await page.goto("/orders");
    await expect(page.getByRole("heading", { level: 1, name: "Your orders" })).toBeAttached();
    await expect(page.getByRole("link", { name: /^Order \d+$/ })).toHaveCount(3);
    await expect(page.getByText("Confirmed")).toHaveCount(3);
  });

  test("T-WEB-038 a seeded seller sees the order line for an own listing on the dashboard", async ({ page }) => {
    await signInSeeded(page, "seller1@example.test", "Sana Seller");
    await page.goto("/dashboard/orders");
    await expect(page.getByRole("row", { name: /Stoneware Mug/ })).toBeAttached();
    await expect(page.getByText("Sampletown")).toHaveCount(0);
  });

  test("T-WEB-051 an order that trust holds is listed as Under review and never as Confirmed (F-WEB-22)", async ({ page }) => {
    // A new account has age 0 days, so the fraud model may hold or block the order. Whatever the decision, the words must match.
    await signUp(page, "Hana Held");
    await addMugToCart(page);
    await page.getByRole("link", { name: /^Cart, 1 item/ }).click();
    await page.getByRole("link", { name: "Checkout" }).click();
    await page.getByLabel(/^Full name/).fill("Hana Held");
    await page.getByLabel(/^Address line/).fill("12 Demo Street");
    await page.getByLabel(/^City/).fill("Sampletown");
    await page.getByLabel(/^Postcode/).fill("10115");
    await page.getByLabel(/^Country/).fill("Demo Land");
    await page.getByRole("button", { name: "Place order" }).click();
    await expect(page.getByRole("heading", { level: 1, name: /^Order \d+$/ })).toBeAttached();
    const status = (await page.getByText(/^Status: /).textContent()) ?? "";
    await page.goto("/orders");
    const row = page.getByRole("row", { name: /^Order \d+/ });
    if (status === "Status: Under review") {
      await expect(row.getByText("Under review")).toBeAttached();
      await expect(row.getByText("Confirmed")).toHaveCount(0);
    } else if (status === "Status: Not confirmed") {
      await expect(row.getByText("Not confirmed")).toBeAttached();
    } else {
      await expect(row.getByText("Confirmed")).toBeAttached();
    }
  });
});
