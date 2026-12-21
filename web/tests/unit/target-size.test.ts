import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const css = fs.readFileSync(path.resolve(import.meta.dirname, "..", "..", "src", "app", "globals.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

/** The declarations of the first rule whose selector list contains the selector. */
function declarationsFor(selector: string): string {
  for (const match of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selectors = (match[1] ?? "").split(",").map((part) => part.trim());
    if (selectors.includes(selector)) return match[2] ?? "";
  }
  return "";
}

describe("target size (NF-A11Y-02)", () => {
  it("T-A11Y-004 the listing title link is at least 44 px high, as UIUX.md section 2.7 requires for links outside text", () => {
    const rule = declarationsFor(".product-card h3 a");
    expect(rule).toMatch(/display:\s*inline-flex/);
    expect(rule).toMatch(/min-height:\s*var\(--control\)/);
  });
});
