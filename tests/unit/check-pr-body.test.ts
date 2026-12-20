import { describe, expect, it } from "vitest";
import { checkPrBody } from "../../scripts/check-pr-body.mjs";

function body(lines: number, extra: string[] = ["Noticed, not changed: nothing.", "Skipped: nothing."]): string {
  const filler = Array.from({ length: Math.max(0, lines - extra.length) }, (_, i) => `Line ${i + 1}.`);
  return [...filler, ...extra].join("\n");
}

describe("pull request description (NF-AUT-02)", () => {
  it("T-AUT-003 ten lines pass and eleven lines fail", () => {
    expect(checkPrBody(body(10)).ok).toBe(true);
    const eleven = checkPrBody(body(11));
    expect(eleven.ok).toBe(false);
    expect(eleven.failures.join(" ")).toMatch(/11 lines/);
  });

  it("T-AUT-004 a description without the Noticed, not changed line fails", () => {
    const result = checkPrBody(body(5, ["Skipped: nothing."]));
    expect(result.ok).toBe(false);
    expect(result.failures.join(" ")).toMatch(/Noticed, not changed/);
  });

  it("T-AUT-004 a description without the Skipped line fails", () => {
    expect(checkPrBody(body(5, ["Noticed, not changed: nothing."])).ok).toBe(false);
  });
});
