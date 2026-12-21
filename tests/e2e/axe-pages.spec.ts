import { expect, test } from "@playwright/test";
import { expectNoViolations, pagesByRole } from "./axe-pages.js";

// NF-A11Y-05. Needs all services running with the seed data (SPEC.md section 11). Runs in GitHub Actions only.
// Axe finds some problems and not others. A clean run is not a compliance claim (SPEC.md section 23).
test.describe("axe on every page of UIUX.md at 320, 768 and 1280 px (NF-A11Y-05)", () => {
  for (const role of ["visitor", "buyer", "seller", "moderator"] as const) {
    test(`T-A11Y-008 axe reports no violations on the ${role} pages`, async ({ page }) => {
      const checks = await expectNoViolations(page, pagesByRole[role]);
      expect(checks).toBe(pagesByRole[role].length * 3);
    });
  }
});
