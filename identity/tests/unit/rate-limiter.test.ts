import { describe, expect, it } from "vitest";
import { RateLimiter } from "../../src/domain/rate-limiter.js";

describe("rate limiter (F-IDN-06)", () => {
  it("T-IDN-018: [identity] the limit resets after the window on a fake clock", () => {
    const clock = { now: 1_000_000 };
    const limiter = new RateLimiter(() => clock.now, 5, 60);
    for (let i = 0; i < 5; i += 1) expect(limiter.hit("ip").allowed).toBe(true);
    const refused = limiter.hit("ip");
    expect(refused.allowed).toBe(false);
    expect(refused.retryAfterSeconds).toBeGreaterThan(0);
    expect(refused.retryAfterSeconds).toBeLessThanOrEqual(60);
    expect(limiter.hit("other").allowed).toBe(true);
    clock.now += 59_000;
    expect(limiter.hit("ip").allowed).toBe(false);
    clock.now += 1_000;
    expect(limiter.hit("ip").allowed).toBe(true);
  });

  it("T-IDN-018: [identity] check does not count and record does", () => {
    const clock = { now: 0 };
    const limiter = new RateLimiter(() => clock.now, 2, 900);
    expect(limiter.check("email").allowed).toBe(true);
    limiter.record("email");
    limiter.record("email");
    expect(limiter.check("email").allowed).toBe(false);
    clock.now += 900_000;
    expect(limiter.check("email").allowed).toBe(true);
  });

  it("T-IDN-018: [identity] old keys are forgotten so memory does not grow without bound", () => {
    const clock = { now: 0 };
    const limiter = new RateLimiter(() => clock.now, 1, 60);
    for (let i = 0; i < 50; i += 1) limiter.hit(`k${i}`);
    clock.now += 61_000;
    limiter.hit("fresh");
    expect(limiter.size()).toBe(1);
  });
});
