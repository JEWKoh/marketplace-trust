import { describe, expect, it } from "vitest";
import { followsVisually } from "../e2e/reading-order.js";

describe("reading order of the focus stops (T-A11Y-003, D-98)", () => {
  const brand = { top: 11, height: 44, left: 16 };

  it("T-A11Y-003 accepts the search field after the brand link when both sit in one centred row", () => {
    expect(followsVisually(brand, { top: 8, height: 50, left: 230 })).toBe(true);
    // A taller field in the same row: its top is 6 px above the brand top, which the old top rule rejected. The centres are equal.
    expect(followsVisually(brand, { top: 5, height: 56, left: 230 })).toBe(true);
  });

  it("T-A11Y-003 accepts a stop on a lower row, whatever its left edge", () => {
    expect(followsVisually({ top: 8, height: 50, left: 600 }, { top: 80, height: 44, left: 16 })).toBe(true);
  });

  it("T-A11Y-003 rejects a stop that is left of the previous one on the same row", () => {
    expect(followsVisually({ top: 8, height: 50, left: 600 }, { top: 11, height: 44, left: 16 })).toBe(false);
  });

  it("T-A11Y-003 rejects a stop that is a row above the previous one, for example a search field placed above the brand", () => {
    expect(followsVisually({ top: 70, height: 44, left: 16 }, { top: 8, height: 44, left: 16 })).toBe(false);
  });
});
