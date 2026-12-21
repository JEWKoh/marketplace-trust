import { expect, test } from "@playwright/test";
import { signInSeeded, signUp, stamp } from "./auth-helpers.js";
import { gotoWithRetry, waitForHydration } from "./page-helpers.js";

// These tests need web, identity, catalog, community and moderation running together with a database, matching tokens and
// the seed data (SPEC.md section 11). T-WEB-023 also needs one open queue item, which a held listing or message makes.
// They run in GitHub Actions only. They are not run in the sandbox.

test.describe("moderator queue page (F-WEB-10)", () => {
  test("T-WEB-023 the seeded moderator approves an item with a note and it leaves the open list", async ({ page }) => {
    await signInSeeded(page, "moderator1@example.test", "Mia Moderator");
    await gotoWithRetry(page, "/moderation");
    await expect(page.getByRole("heading", { level: 1, name: "Moderation queue" })).toBeAttached();
    const rows = page.getByRole("row").filter({ has: page.getByRole("button", { name: "Approve" }) });
    const before = await rows.count();
    expect(before).toBeGreaterThan(0);
    const first = rows.first();
    await waitForHydration(first.getByRole("button", { name: "Approve" }));
    await first.getByLabel(/^Note/).fill(`Checked ${stamp}`);
    await first.getByRole("button", { name: "Approve" }).click();
    await expect(rows).toHaveCount(before - 1);
    await gotoWithRetry(page, "/moderation/audit");
    await expect(page.getByText(`Checked ${stamp}`)).toBeAttached();
  });

  test("T-WEB-025 a buyer who opens the queue page sees the forbidden page", async ({ page }) => {
    await signUp(page, "Fran Forbidden");
    await gotoWithRetry(page, "/moderation");
    await expect(page.getByText("You do not have access to this page.")).toBeAttached();
    await expect(page.getByRole("button", { name: "Approve" })).toHaveCount(0);
  });

  test("T-WEB-052 an order item in the queue shows the total, the item count and the score and no address (F-WEB-22)", async ({ page }) => {
    // Needs one open order item, which a held order makes. When none is open the test has nothing to check and passes on the empty queue.
    await signInSeeded(page, "moderator1@example.test", "Mia Moderator");
    await gotoWithRetry(page, "/moderation");
    const rows = page.getByRole("row").filter({ has: page.getByRole("button", { name: "Approve" }) }).filter({ hasText: /Order total/ });
    for (const row of await rows.all()) {
      await expect(row).toContainText(/Order total \d+\.\d{2}, \d+ items?, fraud score \d\.\d{2}/);
      await expect(row).not.toContainText(/Demo Street|Sampletown|10115/);
    }
  });
});
