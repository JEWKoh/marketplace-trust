import { describe, expect, it } from "vitest";
import { maxWaitSeconds, retryAfterSeconds } from "../e2e/retry-after.js";

describe("wait before the one retry after a 429 (D-97)", () => {
  it("T-WEB-006 uses the Retry-After seconds when the header is a whole number", () => {
    expect(retryAfterSeconds("7")).toBe(7);
    expect(retryAfterSeconds(" 42 ")).toBe(42);
  });

  it("T-WEB-006 waits the 60 s window when the header is missing or not a number of seconds", () => {
    for (const value of [undefined, null, "", "soon", "-3", "1.5", "Wed, 21 Oct 2026 07:28:00 GMT"]) {
      expect(retryAfterSeconds(value), String(value)).toBe(60);
    }
  });

  it("T-WEB-006 waits at least 1 second and never more than the cap", () => {
    expect(retryAfterSeconds("0")).toBe(1);
    expect(retryAfterSeconds("100000")).toBe(maxWaitSeconds);
  });
});
