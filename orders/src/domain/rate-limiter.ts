export interface LimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

/** A sliding window counter per key, in memory. The clock is passed in so tests need no waiting. */
export class RateLimiter {
  private readonly hits = new Map<string, number[]>();
  private lastSweep: number;

  constructor(
    private readonly now: () => number,
    private readonly max: number,
    private readonly windowSeconds: number,
  ) {
    this.lastSweep = now();
  }

  private recent(key: string): number[] {
    const cutoff = this.now() - this.windowSeconds * 1000;
    const kept = (this.hits.get(key) ?? []).filter((time) => time > cutoff);
    if (kept.length === 0) this.hits.delete(key);
    else this.hits.set(key, kept);
    return kept;
  }

  private sweep(): void {
    if (this.now() - this.lastSweep < this.windowSeconds * 1000) return;
    this.lastSweep = this.now();
    for (const key of [...this.hits.keys()]) this.recent(key);
  }

  /** Says whether one more attempt is allowed, without counting it. */
  check(key: string): LimitResult {
    const kept = this.recent(key);
    if (kept.length < this.max) return { allowed: true, retryAfterSeconds: 0 };
    const oldest = kept[0] ?? this.now();
    const wait = Math.ceil((oldest + this.windowSeconds * 1000 - this.now()) / 1000);
    return { allowed: false, retryAfterSeconds: Math.max(1, wait) };
  }

  record(key: string): void {
    this.sweep();
    this.hits.set(key, [...this.recent(key), this.now()]);
  }

  /** Counts the attempt when it is allowed. */
  hit(key: string): LimitResult {
    const result = this.check(key);
    if (result.allowed) this.record(key);
    return result;
  }

  size(): number {
    return this.hits.size;
  }
}
