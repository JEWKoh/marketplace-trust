import { expect, test } from "@playwright/test";
import { password, stamp, submitWithRetry } from "./auth-helpers.js";

// These tests need web and identity running together with a database and matching tokens (SPEC.md section 11).
// They run in GitHub Actions only, from Part 9 on. They are not run in the Part 2 sandbox.

test.describe("sign-up, sign-in and sign-out in a real browser (F-WEB-02)", () => {
  test("T-WEB-004 a visitor signs up and the header shows the name, then signs out", async ({ page }) => {
    await page.goto("/sign-up");
    await page.getByLabel(/^Name/).fill("Pia Playwright");
    await page.getByLabel(/^Email/).fill(`pia-${stamp}@example.test`);
    await page.getByLabel(/^Password/).fill(password);
    await submitWithRetry(page, "Create account", "/api/sign-up");
    await expect(page.getByText("Signed in as Pia Playwright")).toBeAttached();
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page.getByRole("link", { name: "Sign in" })).toBeAttached();
  });

  test("T-WEB-006 a wrong password shows the generic message and sets no cookie", async ({ page, context }) => {
    await page.goto("/sign-in");
    await page.getByLabel(/^Email/).fill(`nobody-${stamp}@example.test`);
    await page.getByLabel(/^Password/).fill("not the right password");
    await submitWithRetry(page, "Sign in", "/api/sign-in");
    await expect(page.locator("p.form-error[role=alert]")).toHaveText("Email or password is not correct.");
    const cookies = await context.cookies();
    expect(cookies.filter((cookie) => /session/i.test(cookie.name))).toEqual([]);
  });
});
