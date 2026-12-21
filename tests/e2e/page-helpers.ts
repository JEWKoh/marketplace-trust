import { expect, type Page } from "@playwright/test";
import { maxReloads, paceDelayMs, problemHeading, problemMessage, problemWaitSeconds } from "./page-retry.js";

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
