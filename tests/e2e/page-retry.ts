// The pure rules behind gotoWithRetry in page-helpers.ts (D-98). No Playwright import, so tests/unit can run them.

/** How many times a problem view is reloaded before the test fails. */
export const maxReloads = 4;

/** Used when the page gives no usable Retry-After. The web app does not show or pass that header on today. */
const defaultWaitSeconds = 15;

/** The longest wait between two reloads. The rate limit windows of the services are 60 s (SPEC.md section 4). */
const longestWaitSeconds = 60;

/**
 * The h1 texts of the two views that web/src/shared/ui/ResultProblem.tsx gives when a service call did not answer with data:
 * the 429 view ("Too many attempts") and UnavailableNotice ("Not available"). The not-found page is a real answer and is not listed.
 */
const problemHeadings: readonly string[] = ["Too many attempts", "Not available"];

/** True when one of the h1 texts of the page is a problem view heading. */
export function isProblemView(headings: readonly string[]): boolean {
  return headings.some((heading) => problemHeadings.includes(heading.trim()));
}

/** The first problem view heading of the page, for the failure message. */
export function problemHeading(headings: readonly string[]): string | undefined {
  return headings.map((heading) => heading.trim()).find((heading) => isProblemView([heading]));
}

/** Seconds to wait before a reload: Retry-After when it is a whole number (1 to 60), else 15. */
export function problemWaitSeconds(retryAfter: string | null | undefined): number {
  const trimmed = retryAfter?.trim() ?? "";
  if (!/^\d+$/.test(trimmed)) return defaultWaitSeconds;
  return Math.min(longestWaitSeconds, Math.max(1, Number(trimmed)));
}

/** The failure message when the page is still a problem view after all reloads. */
export function problemMessage(url: string, heading: string, reloads: number): string {
  return `${url} still shows the problem view "${heading}" after ${reloads} reloads. Most likely a service answered 429 (rate limit, the suite runs from one client IP, D-98) or was not available. Check the service-logs artifact.`;
}

/** The smallest gap in ms between two page loads so that callsPerLoad catalog calls each stay under maxCallsPerMinute. */
export function minGapMs(callsPerLoad: number, maxCallsPerMinute: number): number {
  return Math.ceil((60_000 * callsPerLoad) / maxCallsPerMinute);
}

/** How long to wait before the next load, given when the last one started. */
export function paceDelayMs(lastLoadAt: number | null, now: number, gapMs: number): number {
  if (lastLoadAt === null) return 0;
  return Math.max(0, lastLoadAt + gapMs - now);
}

/** How many times a click that leads to a page is made before the test fails (D-99). */
export const clickMaxAttempts = 4;

/** Used when the page shows no usable Retry-After. */
const clickDefaultWaitSeconds = 20;

/** True when one of the h1 texts is the 429 view of web/src/shared/ui/ResultProblem.tsx. */
export function isRateLimitView(headings: readonly string[]): boolean {
  return headings.some((heading) => heading.trim() === "Too many attempts");
}

/** Seconds to wait before the click is made again: Retry-After when it is a whole number (1 to 60), else 20. */
export function clickWaitSeconds(retryAfter: string | null | undefined): number {
  const trimmed = retryAfter?.trim() ?? "";
  if (!/^\d+$/.test(trimmed)) return clickDefaultWaitSeconds;
  return Math.min(longestWaitSeconds, Math.max(1, Number(trimmed)));
}

/** The failure message when the 429 view is still there after all clicks. */
export function clickMessage(url: string, label: string, clicks: number): string {
  return `Clicking "${label}" on ${url} still shows the 429 view "Too many attempts" after ${clicks} clicks. A service answered 429 (rate limit, the suite runs from one client IP, D-99). Check the service-logs artifact.`;
}
