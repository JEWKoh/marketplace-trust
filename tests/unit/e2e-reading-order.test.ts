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

  it("T-A11Y-003 accepts two cards side by side in one product grid row when the first title wraps (D-100)", () => {
    expect(followsVisually({ top: 568.5, height: 56, left: 89 }, { top: 568.5, height: 44, left: 377 })).toBe(true);
  });

  it("T-A11Y-003 accepts a tall button and a short link that share a header row (D-100)", () => {
    expect(followsVisually({ top: 8, height: 60, left: 16 }, { top: 20, height: 24, left: 200 })).toBe(true);
  });

  it("T-A11Y-003 rejects a box that is really above the previous one, even when it is to the right (D-100)", () => {
    expect(followsVisually({ top: 200, height: 44, left: 16 }, { top: 100, height: 44, left: 400 })).toBe(false);
  });

  it("T-A11Y-003 treats boxes that only touch edge to edge as different rows (D-100)", () => {
    expect(followsVisually({ top: 100, height: 44, left: 400 }, { top: 144, height: 44, left: 16 })).toBe(true);
  });
});
