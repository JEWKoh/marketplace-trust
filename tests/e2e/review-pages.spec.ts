import { expect, test } from "@playwright/test";
import { signInSeeded, signUp } from "./auth-helpers.js";
import { clickAndSettle, gotoWithRetry } from "./page-helpers.js";

// These tests need web, identity, catalog, orders and community running together with a database, matching tokens and the
// seed data (SPEC.md section 11). They run in GitHub Actions only. They are not run in the sandbox.

test.describe("reviews, sentiment and the seller trend (F-WEB-17..F-WEB-19)", () => {
  test("T-WEB-039 a product with seeded reviews shows the share positive with the number of reviews", async ({ page }) => {
    await gotoWithRetry(page, "/search?q=Stoneware");
    await clickAndSettle(page, page.getByRole("link", { name: "Stoneware Mug" }));
    await expect(page.getByRole("heading", { level: 2, name: "Reviews" })).toBeAttached();
    await expect(page.getByText(/^Share positive: \d+%/)).toBeAttached();
    await expect(page.getByText(/\(\d+ reviews?\)/)).toBeAttached();
  });

  test("T-WEB-042 a seeded buyer with a confirmed order and no review of the scarf sees the review form", async ({ page }) => {
    await signInSeeded(page, "buyer1@example.test", "Bea Buyer");
    await gotoWithRetry(page, "/search?q=Scarf");
    await clickAndSettle(page, page.getByRole("link", { name: "Wool Scarf" }));
    await expect(page.getByRole("heading", { level: 2, name: "Write a review" })).toBeAttached();
    await expect(page.getByRole("button", { name: "Send review" })).toBeAttached();
  });

  test("T-WEB-043 a new buyer without an order sees a reason and no form", async ({ page }) => {
    await signUp(page, "Nora NoOrder");
    await gotoWithRetry(page, "/search?q=Stoneware");
    await clickAndSettle(page, page.getByRole("link", { name: "Stoneware Mug" }));
    await expect(page.getByText("Only buyers with a confirmed order can review this item.")).toBeAttached();
    await expect(page.getByRole("button", { name: "Send review" })).toHaveCount(0);
  });

  test("T-WEB-045 the seeded seller sees a table of 8 weeks on the dashboard", async ({ page }) => {
    await signInSeeded(page, "seller1@example.test", "Sana Seller");
    await gotoWithRetry(page, "/dashboard");
    const table = page.getByRole("table", { name: "Positive share by week" });
    await expect(table).toBeAttached();
    await expect(table.getByRole("row")).toHaveCount(9);
  });
});
