export const resendIntervalMs = 60_000;

/**
 * Runs `resendDue` every 60 seconds until the returned function is called. A run that is still going
 * is not started twice, and a failed run is reported and tried again on the next tick. The timer does
 * not keep the process alive. Nothing is kept in memory between runs (design.md section 2.4).
 */
export function startQueueTimer(service: { resendDue(): Promise<void> }, options: { intervalMs?: number; onError?: () => void } = {}): () => void {
  let running = false;
  const timer = setInterval(() => {
    if (running) return;
    running = true;
    service
      .resendDue()
      .catch(() => options.onError?.())
      .finally(() => {
        running = false;
      });
  }, options.intervalMs ?? resendIntervalMs);
  timer.unref();
  return () => clearInterval(timer);
}
