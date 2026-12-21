import fs from "node:fs";
import path from "node:path";
import { test } from "@playwright/test";
import { seededAccounts, sessionFile, signInSeededWithForm } from "./auth-helpers.js";

// Signs each seeded account in once and saves the session for the other specs (D-97). Identity allows 5 sign-ins per
// minute per client IP, so the specs do not sign the seeded accounts in again. Runs in GitHub Actions only (SPEC.md section 11).
// The flows project and the proof project both depend on this one. A session file written less than 30 minutes ago is kept,
// so the second playwright command of the same workflow run does not sign in a second time.
const freshMs = 30 * 60 * 1000;

for (const account of seededAccounts) {
  test(`sign in ${account.email} once and save the session`, async ({ page }) => {
    const file = sessionFile(account.email);
    if (fs.existsSync(file) && Date.now() - fs.statSync(file).mtimeMs < freshMs) return;
    await signInSeededWithForm(page, account.email, account.name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await page.context().storageState({ path: file });
  });
}
