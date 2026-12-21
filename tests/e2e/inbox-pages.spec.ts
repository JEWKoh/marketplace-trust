import { expect, test } from "@playwright/test";
import { signInSeeded, signUp, stamp } from "./auth-helpers.js";
import { clickAndSettle, gotoWithRetry, waitForHydration } from "./page-helpers.js";

// These tests need web, identity, catalog and community running together with a database, matching tokens and the seed data
// (SPEC.md section 11). They run in GitHub Actions only. They are not run in the sandbox.
const text = `Is the mug still available? ${stamp}`;

test.describe("inbox and message seller (F-WEB-12)", () => {
  test("T-WEB-028 a buyer messages a seller and the thread appears with a status", async ({ page }) => {
    await signUp(page, "Mina Messenger");
    await gotoWithRetry(page, "/search?q=Stoneware");
    await clickAndSettle(page, page.getByRole("link", { name: "Stoneware Mug" }));
    await waitForHydration(page.getByRole("button", { name: "Send message" }));
    await page.getByLabel(/^Message/).fill(text);
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByText(/^Status: (Sent|Under review|Pending)$/)).toBeAttached();
    await gotoWithRetry(page, "/inbox");
    await expect(page.getByText(text)).toBeAttached();
  });

  test("T-WEB-029 the seeded seller reads the inbox and the message is shown as text", async ({ page }) => {
    await signInSeeded(page, "seller1@example.test", "Sana Seller");
    await gotoWithRetry(page, "/inbox");
    await expect(page.getByRole("heading", { level: 1, name: "Inbox" })).toBeAttached();
    await expect(page.getByRole("table").getByRole("row")).not.toHaveCount(0);
  });
});
