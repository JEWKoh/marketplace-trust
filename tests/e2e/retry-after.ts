/** The longest wait before the one retry after a 429. Identity's windows are 60 s (SPEC.md section 4). */
export const maxWaitSeconds = 120;

/** Used when the answer has no usable Retry-After: the web app does not pass that header on, so wait the 60 s window. */
const windowSeconds = 60;

/** How long to wait before the one retry. Only a whole number of seconds is read. The result is between 1 and maxWaitSeconds. */
export function retryAfterSeconds(header: string | null | undefined): number {
  const trimmed = header?.trim() ?? "";
  if (!/^\d+$/.test(trimmed)) return windowSeconds;
  return Math.min(maxWaitSeconds, Math.max(1, Number(trimmed)));
}
