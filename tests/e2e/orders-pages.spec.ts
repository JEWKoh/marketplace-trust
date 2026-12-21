import { expect, test, type Page } from "@playwright/test";
import { signInSeeded, signUp } from "./auth-helpers.js";
import { clickAndSettle, gotoWithRetry, waitForHydration } from "./page-helpers.js";

// These tests need web, identity, catalog and orders running together with a database, matching tokens and the seed data
// (SPEC.md section 11). They run in GitHub Actions only, from Part 9 on. They are not run in the Part 4 sandbox.

async function addMugToCart(page: Page): Promise<void> {
  await gotoWithRetry(page, "/search?q=Stoneware");
  await clickAndSettle(page, page.getByRole("link", { name: "Stoneware Mug" }));
  // A click before React has attached to the button does nothing, so wait for that first (D-99).
  const add = page.getByRole("button", { name: "Add to cart" });
  await waitForHydration(add);
  await add.click();
}

test.describe("cart, checkout and orders (F-WEB-13..F-WEB-16)", () => {
  test("T-WEB-031 adding a product shows 1 in the header", async ({ page }) => {
    await addMugToCart(page);
    await expect(page.getByRole("link", { name: "Cart, 1 item" })).toBeAttached();
  });

  test("T-WEB-034 a buyer checks out with the demo payment and sees the order number and status", async ({ page }) => {
    await signUp(page, "Cleo Checkout");
    await addMugToCart(page);
    await clickAndSettle(page, page.getByRole("link", { name: /^Cart, 1 item/ }));
    // The product page also shows "Stoneware Mug" (breadcrumb, h1, status region), so wait for the cart page first, then look in its table.
    await expect(page).toHaveURL(/\/cart$/);
    await expect(page.getByRole("heading", { level: 1, name: "Your cart" })).toBeAttached();
    await expect(page.getByRole("table", { name: "Items in your cart" }).getByRole("link", { name: "Stoneware Mug" })).toBeAttached();
    await clickAndSettle(page, page.getByRole("link", { name: "Checkout" }));
    await expect(page.getByText("Demo payment, no card needed")).toBeAttached();
    await waitForHydration(page.getByRole("button", { name: "Place order" }));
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
    await gotoWithRetry(page, "/orders");
    await expect(page.getByRole("heading", { level: 1, name: "Your orders" })).toBeAttached();
    await expect(page.getByRole("link", { name: /^Order \d+$/ })).toHaveCount(3);
    await expect(page.getByText("Confirmed")).toHaveCount(3);
  });

  test("T-WEB-038 a seeded seller sees the order line for an own listing on the dashboard", async ({ page }) => {
    await signInSeeded(page, "seller1@example.test", "Sana Seller");
    await gotoWithRetry(page, "/dashboard/orders");
    // The seeded order of Bea Buyer is told apart by listing and buyer: T-WEB-034 in the same run also orders a Stoneware Mug (buyer Cleo),
    // so a row filter on the mug alone matches two rows (strict mode violation). The address text must still be absent.
    await expect(page.getByRole("row").filter({ hasText: "Stoneware Mug" }).filter({ hasText: "Bea Buyer" }).first()).toBeAttached();
    await expect(page.getByText("Sampletown")).toHaveCount(0);
  });

  test("T-WEB-051 an order that trust holds is listed as Under review and never as Confirmed (F-WEB-22)", async ({ page }) => {
    // A new account has age 0 days, so the fraud model may hold or block the order. Whatever the decision, the words must match.
    await signUp(page, "Hana Held");
    await addMugToCart(page);
    await clickAndSettle(page, page.getByRole("link", { name: /^Cart, 1 item/ }));
    await clickAndSettle(page, page.getByRole("link", { name: "Checkout" }));
    await waitForHydration(page.getByRole("button", { name: "Place order" }));
    await page.getByLabel(/^Full name/).fill("Hana Held");
    await page.getByLabel(/^Address line/).fill("12 Demo Street");
    await page.getByLabel(/^City/).fill("Sampletown");
    await page.getByLabel(/^Postcode/).fill("10115");
    await page.getByLabel(/^Country/).fill("Demo Land");
    await page.getByRole("button", { name: "Place order" }).click();
    await expect(page.getByRole("heading", { level: 1, name: /^Order \d+$/ })).toBeAttached();
    const status = (await page.getByText(/^Status: /).textContent()) ?? "";
    await gotoWithRetry(page, "/orders");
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
