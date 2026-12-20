import { describe, expect, it } from "vitest";
import { checkPairs, checkUiux, contrastRatio } from "../../scripts/contrast-check.mjs";
import { readRepoFile } from "../helpers/repo-root.js";

describe("contrast check (NF-A11Y-01)", () => {
  it("T-A11Y-001 every pair in UIUX.md meets its ratio", () => {
    const result = checkUiux(readRepoFile("UIUX.md"));
    expect(result.failures).toEqual([]);
    expect(result.results.length).toBeGreaterThanOrEqual(20);
    expect(result.ok).toBe(true);
  });

  it("T-A11Y-002 a pair at about 2.5 to 1 fails", () => {
    const ratio = contrastRatio("#A5A5A5", "#FFFFFF");
    expect(ratio).toBeGreaterThan(2.4);
    expect(ratio).toBeLessThan(2.6);
    const result = checkPairs([{ name: "fixture", fg: "#A5A5A5", bg: "#FFFFFF", kind: "text" }]);
    expect(result.ok).toBe(false);
    expect(result.failures[0]?.name).toBe("fixture");
  });

  it("T-A11Y-014 normal text at 4.0 fails and large text at 3.2 passes", () => {
    expect(contrastRatio("#7F7F7F", "#FFFFFF")).toBeCloseTo(4.0, 1);
    expect(contrastRatio("#8F8F8F", "#FFFFFF")).toBeCloseTo(3.2, 1);
    const normal = checkPairs([{ name: "normal", fg: "#7F7F7F", bg: "#FFFFFF", kind: "text" }]);
    const large = checkPairs([{ name: "large", fg: "#8F8F8F", bg: "#FFFFFF", kind: "large" }]);
    expect(normal.ok).toBe(false);
    expect(large.ok).toBe(true);
  });
});
