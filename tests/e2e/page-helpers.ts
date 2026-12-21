import { expect, test, type Browser, type BrowserContext, type Locator, type Page, type Response } from "@playwright/test";
import { clickMaxAttempts, clickMessage, clickWaitSeconds, isRateLimitView, maxReloads, paceDelayMs, problemHeading, problemMessage, problemWaitSeconds } from "./page-retry.js";

// The one place that opens a page (D-98). Runs in GitHub Actions only (SPEC.md section 11).
// Catalog allows 120 user requests per minute per client IP, every test runs from one IP, and one page load makes up to 3 catalog calls.
// A 429 turns the whole page into the problem view of web/src/shared/ui/ResultProblem.tsx. So a page is opened, checked for that
// view, and reloaded after a wait when it shows one. The production limits and the problem view are not changed.

let lastLoadAt: number | null = null;

async function waitUntil(milliseconds: number): Promise<void> {
  if (milliseconds <= 0) return;
  // A condition, not a fixed sleep (NF-TST-02): poll until the time has passed.
  const notBefore = Date.now() + milliseconds;
  await expect.poll(() => Date.now() >= notBefore, { intervals: [250, 500, 1000], timeout: milliseconds + 5_000 }).toBe(true);
}

async function headingsOf(page: Page): Promise<string[]> {
  return page.getByRole("heading", { level: 1 }).allInnerTexts();
}

/**
 * Opens the page. When it shows the web problem view, waits the Retry-After seconds (15 s when there is none) and reloads,
 * up to 4 times, then fails with a message that names the page. paceMs keeps at least that many ms between two loads of the same
 * process, which the axe tests use to stay under about 90 catalog calls per minute.
 */
export async function gotoWithRetry(page: Page, url: string, options: { paceMs?: number } = {}): Promise<void> {
  if (options.paceMs !== undefined) await waitUntil(paceDelayMs(lastLoadAt, Date.now(), options.paceMs));
  lastLoadAt = Date.now();
  let response = await page.goto(url);
  for (let reload = 0; ; reload += 1) {
    const heading = problemHeading(await headingsOf(page));
    if (heading === undefined) return;
    if (reload === maxReloads) throw new Error(problemMessage(url, heading, maxReloads));
    await waitUntil(problemWaitSeconds(response?.headers()["retry-after"]) * 1000);
    lastLoadAt = Date.now();
    response = await page.reload();
  }
}

/**
 * The page is hydrated when React has put its props on the element. Before that a click or a keystroke on a client component is lost
 * or its text is reset (D-99). React sets __reactProps$<id> on a DOM node when it attaches to it.
 */
export async function waitForHydration(locator: Locator): Promise<void> {
  await expect.poll(() => locator.evaluate((element) => Object.keys(element).some((key) => key.startsWith("__reactProps$"))), { timeout: 15_000 }).toBe(true);
}

/**
 * Clicks a link or a button that leads to a page and checks the page that comes up. When it shows the 429 view ("Too many attempts"),
 * waits the Retry-After seconds (20 s when none is shown), goes back and clicks again, up to 4 clicks, then fails with a message
 * that names the page. Only for clicks that call catalog, orders, community or identity (D-99).
 */
export async function clickAndSettle(page: Page, locator: Locator): Promise<void> {
  const label = String(locator);
  const from = page.url();
  for (let click = 1; ; click += 1) {
    let retryAfter: string | undefined;
    const remember = (response: Response): void => {
      if (response.request().isNavigationRequest() && response.status() === 429) retryAfter = response.headers()["retry-after"];
    };
    page.on("response", remember);
    await locator.click();
    // The click starts a navigation. Wait until the address changed or the 429 view is there, then settle.
    await expect.poll(async () => page.url() !== from || isRateLimitView(await headingsOf(page)), { timeout: 10_000 }).toBe(true).catch(() => undefined);
    await page.waitForLoadState("load");
    // The page streams in behind the "Loading" skeleton of web/src/app/loading.tsx, and the 429 view is part of that stream.
    await expect(page.getByRole("main")).not.toContainText("Loading", { timeout: 15_000 }).catch(() => undefined);
    page.off("response", remember);
    if (!isRateLimitView(await headingsOf(page))) return;
    if (click === clickMaxAttempts) throw new Error(clickMessage(page.url(), label, clickMaxAttempts));
    await waitUntil(clickWaitSeconds(retryAfter) * 1000);
    await page.goBack();
  }
}

/**
 * A second browser context for the same project. The `page` fixture gets baseURL from the project, but browser.newContext() and
 * browser.newPage() do not, so a relative address such as "/" fails with "Cannot navigate to invalid URL" (D-101).
 */
export function newProjectContext(browser: Browser): Promise<BrowserContext> {
  return browser.newContext({ baseURL: test.info().project.use.baseURL });
}
