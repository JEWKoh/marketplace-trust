import { expect, test } from "@playwright/test";

// These tests need web, identity and catalog running together with a database, matching tokens and the seed data
// (SPEC.md section 11). They run in GitHub Actions only, from Part 9 on. They are not run in the Part 3 sandbox.
const password = "a long enough password";
const stamp = `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;

async function signUp(page: import("@playwright/test").Page, name: string): Promise<void> {
  await page.goto("/sign-up");
  await page.getByLabel(/^Name/).fill(name);
  await page.getByLabel(/^Email/).fill(`${name.toLowerCase().replace(/\W+/g, "-")}-${stamp}@example.test`);
  await page.getByLabel(/^Password/).fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText(`Signed in as ${name}`)).toBeAttached();
}

test.describe("browse the seeded catalog (F-WEB-03..F-WEB-06)", () => {
  test("T-WEB-007 the home page shows 8 cards and 4 categories", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("article")).toHaveCount(8);
    await expect(page.getByRole("navigation", { name: "Categories" }).getByRole("link")).toHaveCount(4);
  });

  test("T-WEB-008 a category page shows only that category", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("navigation", { name: "Categories" }).getByRole("link", { name: "Outdoors" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Outdoors" })).toBeAttached();
    await expect(page.getByRole("article")).toHaveCount(3);
  });

  test("T-WEB-010 filters apply and the count updates", async ({ page }) => {
    await page.goto("/search");
    await page.getByLabel("Category").selectOption("stationery");
    await page.getByLabel(/^Maximum price/).fill("22");
    await page.getByRole("button", { name: "Apply" }).click();
    await expect(page.getByRole("heading", { level: 2, name: "2 results" })).toBeAttached();
  });

  test("T-WEB-012 filters work by keyboard and focus returns to the results heading", async ({ page }) => {
    await page.goto("/search");
    await page.getByLabel(/^Search text/).focus();
    await page.keyboard.type("mug");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { level: 2, name: /result/ })).toBeFocused();
  });

  test("T-WEB-013 the product page shows picture, price, seller and description", async ({ page }) => {
    await page.goto("/search?q=Stoneware");
    await page.getByRole("link", { name: "Stoneware Mug" }).click();
    await expect(page.getByRole("img", { name: /stoneware mug/i })).toBeAttached();
    await expect(page.getByText("$18.00")).toBeAttached();
    await expect(page.getByRole("link", { name: "Sana Seller" })).toBeAttached();
    await expect(page.getByText("A hand glazed mug that holds 300 ml. Dishwasher safe.")).toBeAttached();
  });

  test("T-WEB-014 an unknown listing gives the not-found page", async ({ page }) => {
    await page.goto("/p/00000000-0000-4000-8000-00000000ffff");
    await expect(page.getByRole("heading", { level: 1, name: "We could not find that page." })).toBeAttached();
  });

  test("T-WEB-016 the seller profile lists the seller's items", async ({ page }) => {
    await page.goto("/search?q=Stoneware");
    await page.getByRole("link", { name: "Stoneware Mug" }).click();
    await page.getByRole("link", { name: "Sana Seller" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Sana Seller" })).toBeAttached();
    await expect(page.getByRole("article")).toHaveCount(3);
  });
});

test.describe("sell and manage listings (F-WEB-07, F-WEB-08)", () => {
  test("T-WEB-018 a buyer sees the Become a seller action", async ({ page }) => {
    await signUp(page, "Bea Buyer");
    await page.goto("/sell");
    await expect(page.getByRole("button", { name: "Become a seller" })).toBeAttached();
  });

  test("T-WEB-017 a seller creates a listing and finds it on the dashboard with a status, T-WEB-020 and it is listed with status text", async ({ page }) => {
    await signUp(page, "Sid Seller");
    await page.goto("/become-seller");
    await page.getByRole("button", { name: "Become a seller" }).click();
    await page.goto("/sell");
    await page.getByLabel(/^Title/).fill(`Desk lamp ${stamp}`);
    await page.getByLabel(/^Description/).fill("A small lamp.");
    await page.getByLabel(/^Price/).fill("18.00");
    await page.getByLabel(/^Category/).selectOption("home");
    await page.getByRole("radio", { name: "Lamp" }).check();
    await page.getByRole("button", { name: "Create listing" }).click();
    await expect(page.getByText(/^Status: /)).toBeAttached();
    await page.getByRole("link", { name: "View your listings" }).click();
    const row = page.getByRole("row", { name: new RegExp(`Desk lamp ${stamp}`) });
    await expect(row).toBeAttached();
    await expect(row.getByText(/Published|Under review|Pending/)).toBeAttached();
  });
});
