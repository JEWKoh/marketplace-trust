import { describe, expect, it } from "vitest";
import { clickMaxAttempts, clickMessage, clickWaitSeconds, isRateLimitView, isProblemView, maxReloads, minGapMs, paceDelayMs, problemMessage, problemWaitSeconds } from "../e2e/page-retry.js";
import { readRepoFile } from "../helpers/repo-root.js";

describe("the web problem view is detected by its heading (D-98)", () => {
  it("T-WEB-007 finds the 429 view and the unavailable view, which ResultProblem.tsx and UnavailableNotice.tsx render", () => {
    expect(isProblemView(["Too many attempts"])).toBe(true);
    expect(isProblemView(["Not available"])).toBe(true);
    expect(isProblemView([" Not available "])).toBe(true);
  });

  it("T-WEB-007 does not take a normal page or the not-found page for a problem view", () => {
    expect(isProblemView(["Welcome to Marketplace Trust"])).toBe(false);
    expect(isProblemView(["We could not find that page."])).toBe(false);
    expect(isProblemView([])).toBe(false);
  });
});

describe("the wait before a reload of a problem view (D-98)", () => {
  it("T-WEB-007 uses Retry-After when it is a whole number, at most 60 s", () => {
    expect(problemWaitSeconds("7")).toBe(7);
    expect(problemWaitSeconds("0")).toBe(1);
    expect(problemWaitSeconds("500")).toBe(60);
  });

  it("T-WEB-007 waits 15 s when the page gave no usable Retry-After", () => {
    for (const value of [undefined, null, "", "soon", "-3", "1.5", "Wed, 21 Oct 2026 07:28:00 GMT"]) {
      expect(problemWaitSeconds(value), String(value)).toBe(15);
    }
  });

  it("T-WEB-007 reloads at most 4 times and the failure message names the page, the heading and the cause", () => {
    expect(maxReloads).toBe(4);
    const message = problemMessage("/c/outdoors", "Too many attempts", maxReloads);
    expect(message).toContain("/c/outdoors");
    expect(message).toContain("Too many attempts");
    expect(message).toContain("4 reloads");
    expect(message).toMatch(/rate limit|not available/i);
  });
});

describe("pacing of page loads (D-98)", () => {
  it("T-WEB-007 keeps 3 catalog calls per load under 90 calls a minute: at least 2 s between loads", () => {
    expect(minGapMs(3, 90)).toBe(2000);
    expect(minGapMs(3, 120)).toBe(1500);
  });

  it("T-WEB-007 waits only for what is left of the gap", () => {
    expect(paceDelayMs(null, 10_000, 2000)).toBe(0);
    expect(paceDelayMs(10_000, 10_500, 2000)).toBe(1500);
    expect(paceDelayMs(10_000, 12_000, 2000)).toBe(0);
    expect(paceDelayMs(10_000, 20_000, 2000)).toBe(0);
  });
});

describe("every page load of the e2e specs goes through the helper (D-98)", () => {
  const files = [
    "auth-helpers.ts",
    "axe-pages.ts",
    "catalog-pages.spec.ts",
    "inbox-pages.spec.ts",
    "moderation-pages.spec.ts",
    "orders-pages.spec.ts",
    "proof-helpers.ts",
    "proof-script.spec.ts",
    "review-pages.spec.ts",
  ];

  it("T-WEB-007 has no direct page.goto in the specs and helpers that load catalog pages", () => {
    for (const file of files) {
      const body = readRepoFile(`tests/e2e/${file}`).split("\n").filter((line) => !/^\s*\/\//.test(line)).join("\n");
      expect(body, file).not.toMatch(/\.goto\(/);
    }
  });

  it("T-WEB-007 keeps the helper in one file, page-helpers.ts, which is the only caller of goto and reload", () => {
    const body = readRepoFile("tests/e2e/page-helpers.ts");
    expect(body).toMatch(/export async function gotoWithRetry\b/);
    expect(body.match(/\.goto\(/g)?.length).toBe(1);
    expect(body.match(/\.reload\(/g)?.length).toBe(1);
  });

  it("T-A11Y-008 paces the axe page loads", () => {
    const body = readRepoFile("tests/e2e/axe-pages.ts");
    expect(body).toMatch(/minGapMs\(3, 90\)/);
    expect(body).toMatch(/paceMs/);
  });
});

describe("T-WEB-034 waits for the cart page before it asserts on it (D-98)", () => {
  it("T-WEB-034 checks the cart URL and looks in the cart table, not for text that the product page also shows", () => {
    const body = readRepoFile("tests/e2e/orders-pages.spec.ts");
    const start = body.indexOf("T-WEB-034");
    const block = body.slice(start, body.indexOf("T-WEB-036"));
    expect(block).toMatch(/toHaveURL\(\/\\\/cart\$\/\)/);
    expect(block).toMatch(/getByRole\("table", \{ name: "Items in your cart" \}\)\.getByRole\("link", \{ name: "Stoneware Mug" \}\)/);
    expect(block).not.toMatch(/getByText\("Stoneware Mug"\)/);
  });
});

describe("proof script steps 4 and 12 (D-98)", () => {
  const proof = (): string => readRepoFile("tests/e2e/proof-script.spec.ts");

  it("T-TST-004 step 4 finds the review field by role, because getByLabel(/^Review/) also matches the section labelled Reviews (aria-labelledby)", () => {
    expect(proof()).toMatch(/getByRole\("textbox", \{ name: \/\^Review\/ \}\)/);
    expect(proof()).not.toMatch(/getByLabel\(\/\^Review\/\)/);
    expect(readRepoFile("web/src/features/community/components/ReviewsSection.tsx")).toMatch(/aria-labelledby="reviews-title"/);
  });

  it("T-TST-004 step 12 runs the work of four axe tests in one test, so it is marked slow (three times the test timeout)", () => {
    expect(proof()).toMatch(/test\.slow\(\)/);
    expect(readRepoFile("tests/e2e/playwright.config.ts")).toMatch(/timeout: 150_000/);
  });
});

describe("a click that leads to a page is guarded against the 429 view (D-99)", () => {
  it("T-WEB-007 takes only the Too many attempts heading for the rate limit view", () => {
    expect(isRateLimitView(["Too many attempts"])).toBe(true);
    expect(isRateLimitView([" Too many attempts "])).toBe(true);
    expect(isRateLimitView(["Not available"])).toBe(false);
    expect(isRateLimitView(["Welcome to Marketplace Trust"])).toBe(false);
    expect(isRateLimitView([])).toBe(false);
  });

  it("T-WEB-007 clicks at most 4 times and waits Retry-After, or 20 s when the page shows none", () => {
    expect(clickMaxAttempts).toBe(4);
    expect(clickWaitSeconds("7")).toBe(7);
    expect(clickWaitSeconds("500")).toBe(60);
    for (const value of [undefined, null, "", "soon"]) expect(clickWaitSeconds(value), String(value)).toBe(20);
  });

  it("T-WEB-007 names the page and the cause when the view stays", () => {
    const message = clickMessage("/p/1", "Stoneware Mug", clickMaxAttempts);
    expect(message).toContain("/p/1");
    expect(message).toContain("Stoneware Mug");
    expect(message).toContain("4 clicks");
    expect(message).toMatch(/429|rate limit/i);
  });

  it("T-WEB-007 keeps every click on a link in the specs and helpers behind clickAndSettle, and the helper in page-helpers.ts", () => {
    expect(readRepoFile("tests/e2e/page-helpers.ts")).toMatch(/export async function clickAndSettle\b/);
    for (const file of ["axe-pages.ts", "catalog-pages.spec.ts", "inbox-pages.spec.ts", "orders-pages.spec.ts", "proof-helpers.ts", "proof-script.spec.ts", "review-pages.spec.ts"]) {
      const body = readRepoFile(`tests/e2e/${file}`).split("\n").filter((line) => !/^\s*\/\//.test(line)).join("\n");
      expect(body, file).not.toMatch(/getByRole\("link"[^\n]*\)\.click\(\)/);
    }
  });
});

describe("T-A11Y-003, T-WEB-012 and T-WEB-038 wait for the page and name one row (D-99)", () => {
  it("T-A11Y-003 waits for the heading and for Loading to leave main before it reads the links and presses Tab", () => {
    const body = readRepoFile("tests/e2e/web-shell.spec.ts");
    const start = body.indexOf("T-A11Y-003");
    const block = body.slice(start, body.indexOf("T-A11Y-004"));
    const wait = block.indexOf("Welcome to Marketplace Trust");
    expect(wait).toBeGreaterThan(-1);
    expect(block).toMatch(/getByRole\("main"\)[^\n]*not\.toContainText\("Loading"\)/);
    expect(wait).toBeLessThan(block.indexOf("allInnerTexts"));
    expect(wait).toBeLessThan(block.indexOf("keyboard.press"));
  });

  it("T-WEB-038 selects the order row by listing and buyer, and keeps the address check", () => {
    const body = readRepoFile("tests/e2e/orders-pages.spec.ts");
    const block = body.slice(body.indexOf("T-WEB-038"), body.indexOf("T-WEB-051"));
    expect(block).toMatch(/hasText: "Bea Buyer"/);
    expect(block).not.toMatch(/getByRole\("row", \{ name: \/Stoneware Mug\/ \}\)\)/);
    expect(block).toMatch(/getByText\("Sampletown"\)\)\.toHaveCount\(0\)/);
  });

  it("T-WEB-012 waits for hydration, for the typed value and for q=mug in the address before it checks focus", () => {
    const body = readRepoFile("tests/e2e/catalog-pages.spec.ts");
    const block = body.slice(body.indexOf("T-WEB-012"), body.indexOf("T-WEB-013"));
    expect(block).toMatch(/waitForHydration/);
    expect(block).toMatch(/toHaveValue\("mug"\)/);
    expect(block).toMatch(/toHaveURL\(\/\[\?&\]q=mug/);
    expect(block.indexOf("toHaveURL")).toBeGreaterThan(block.indexOf('press("Enter")'));
    expect(block.indexOf("toBeFocused")).toBeGreaterThan(block.indexOf("toHaveURL"));
  });
});
