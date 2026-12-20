import { expect, test } from "@playwright/test";

// These tests need web and identity running together with a database and matching tokens (SPEC.md section 11).
// They run in GitHub Actions only, from Part 9 on. They are not run in the Part 2 sandbox.
const password = "a long enough password";
const stamp = `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;

test.describe("sign-up, sign-in and sign-out in a real browser (F-WEB-02)", () => {
  test("T-WEB-004 a visitor signs up and the header shows the name, then signs out", async ({ page }) => {
    await page.goto("/sign-up");
    await page.getByLabel(/^Name/).fill("Pia Playwright");
    await page.getByLabel(/^Email/).fill(`pia-${stamp}@example.test`);
    await page.getByLabel(/^Password/).fill(password);
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText("Signed in as Pia Playwright")).toBeAttached();
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page.getByRole("link", { name: "Sign in" })).toBeAttached();
  });

  test("T-WEB-006 a wrong password shows the generic message and sets no cookie", async ({ page, context }) => {
    await page.goto("/sign-in");
    await page.getByLabel(/^Email/).fill(`nobody-${stamp}@example.test`);
    await page.getByLabel(/^Password/).fill("not the right password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("alert")).toHaveText("Email or password is not correct.");
    const cookies = await context.cookies();
    expect(cookies.filter((cookie) => /session/i.test(cookie.name))).toEqual([]);
  });
});
