import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  checkAutonomy,
  checkErrorCodes,
  checkFeatureTags,
  checkNoConformanceClaim,
  checkProgressFields,
  checkProgressLength,
  checkTraceability,
  checkTestTitles,
} from "../../scripts/check-docs.mjs";
import { readRepoFile, repoRoot } from "../helpers/repo-root.js";

const coverageMap = (rows: string[]): string =>
  ["### Requirement covered by each test", "", "| Requirement | IDs |", "|---|---|", ...rows, ""].join("\n");

const traceTable = (rows: string[]): string =>
  [
    "## 17. Requirements and traceability",
    "",
    "| ID | Title | Owner | Batch | Scenario (T-ID) | Tasks (test, implement) |",
    "|---|---|---|---|---|---|",
    ...rows,
    "",
  ].join("\n");

const specSection2 = "## 2. Parts and batches\n\n- [ ] K-1.1.1 test (platform): a\n- [ ] K-1.1.2 feat (platform): b\n\n## 3. Services\n";

describe("documentation consistency (NF-DOC-02)", () => {
  it("T-DOC-003 a T-ID that covers two requirements is caught", () => {
    const design = coverageMap(["| NF-A-01 | T-A-001, T-A-002 |", "| NF-B-01 | T-A-002 |"]);
    const spec = specSection2 + traceTable(["| NF-A-01 | A | platform | 1.1 | x (T-A-001) | K-1.1.1 / K-1.1.2 |"]);
    const result = checkTraceability({ spec, designs: [design] });
    expect(result.ok).toBe(false);
    expect(result.failures.join(" ")).toMatch(/T-A-002/);
  });

  it("T-DOC-004 a requirement without a task is caught", () => {
    const design = coverageMap(["| NF-A-01 | T-A-001 |"]);
    const spec =
      specSection2 +
      traceTable([
        "| NF-A-01 | A | platform | 1.1 | x (T-A-001) | K-1.1.1 / K-1.1.2 |",
        "| NF-B-01 | B | platform | 1.1 | y (T-B-001) |  |",
        "| NF-C-01 | C | platform | 1.1 | z (T-C-001) | K-9.9.9 / K-9.9.8 |",
      ]);
    const result = checkTraceability({ spec, designs: [design] });
    expect(result.ok).toBe(false);
    expect(result.failures.join(" ")).toMatch(/NF-B-01/);
    expect(result.failures.join(" ")).toMatch(/NF-C-01/);
  });

  it("T-DOC-003 the real documents have no orphan T-ID and every requirement has tasks", () => {
    const designs = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => {
      const folder = ["platform", "identity", "catalog", "orders", "trust", "community", "moderation", "fraud", "proof"][n - 1];
      return readRepoFile(`.kiro/specs/part-${n}-${folder}/design.md`);
    });
    const result = checkTraceability({ spec: readRepoFile("SPEC.md"), designs });
    expect(result.failures).toEqual([]);
  });

  it("NF-DOC-02 error codes in SPEC.md section 5.3 equal contracts/errors.ts", () => {
    expect(checkErrorCodes(readRepoFile("SPEC.md"), readRepoFile("contracts/errors.ts")).failures).toEqual([]);
    const result = checkErrorCodes(readRepoFile("SPEC.md"), "export const errorCodes = { E_VALIDATION: 400 } as const;");
    expect(result.ok).toBe(false);
  });
});

describe("progress file (NF-DOC-03, NF-DOC-06)", () => {
  const fields = [
    "Last completed Part: none",
    "Branch: `part-1-platform`. Pull request: none yet.",
    "Next step: K-1.1.1",
    "Open problems: none",
  ];

  it("T-DOC-005 PROGRESS.md has at most 25 lines and a fixture with 26 fails", () => {
    expect(checkProgressLength(readRepoFile("PROGRESS.md")).ok).toBe(true);
    expect(checkProgressLength(Array.from({ length: 25 }, () => "x").join("\n") + "\n").ok).toBe(true);
    expect(checkProgressLength(Array.from({ length: 26 }, () => "x").join("\n") + "\n").ok).toBe(false);
  });

  it("T-DOC-010 a progress file with all four fields passes", () => {
    expect(checkProgressFields(fields.join("\n")).ok).toBe(true);
    expect(checkProgressFields(readRepoFile("PROGRESS.md")).failures).toEqual([]);
  });

  it("T-DOC-011 a progress file without the next step fails", () => {
    const result = checkProgressFields(fields.filter((line) => !line.startsWith("Next step")).join("\n"));
    expect(result.ok).toBe(false);
    expect(result.failures.join(" ")).toMatch(/Next step/);
  });
});

describe("no conformance claim (NF-A11Y-08)", () => {
  it("T-A11Y-012 a sentence that says the site is WCAG compliant fails", () => {
    const result = checkNoConformanceClaim([{ path: "fixture.md", text: "Our site is WCAG 2.2 AA compliant." }]);
    expect(result.ok).toBe(false);
    expect(result.failures[0].file).toBe("fixture.md");
    expect(checkNoConformanceClaim([{ path: "b.md", text: "The marketplace conforms to WCAG 2.2." }]).ok).toBe(false);
  });

  it("T-A11Y-012 a target and a denial are allowed", () => {
    const text = "WCAG 2.2 AA is a target. No claim of WCAG conformance is made.\nWe do not say the site complies with WCAG.";
    expect(checkNoConformanceClaim([{ path: "c.md", text }]).ok).toBe(true);
  });
});

describe("autonomy rules (NF-AUT-01)", () => {
  it("T-AUT-001 SPEC.md section 14 has rules 1 to 7 and the hard stops", () => {
    const result = checkAutonomy(readRepoFile("SPEC.md"));
    expect(result.failures).toEqual([]);
  });

  it("T-AUT-001 a document without rule 4 fails", () => {
    const spec = readRepoFile("SPEC.md").replace(/^4\. Review stays separate[^\n]*\n/m, "");
    expect(checkAutonomy(spec).ok).toBe(false);
  });

  it("T-AUT-002 a sentence that waits for approval outside the hard stops fails", () => {
    const spec = readRepoFile("SPEC.md").replace(
      "## 15. Folder layout and environment",
      "Before coding, stop and wait for the owner to approve the plan.\n\n## 15. Folder layout and environment",
    );
    const result = checkAutonomy(spec);
    expect(result.ok).toBe(false);
    expect(result.failures.join(" ")).toMatch(/wait/i);
  });
});

describe("feature file tags (D-14)", () => {
  it("D-14 every scenario has exactly one F-ID or NF-ID tag and one T-ID tag", () => {
    const text = "Feature: x\n\n  @NF-A-01 @T-A-001\n  Scenario: ok\n    Given a\n\n  @T-A-002\n  Scenario: no requirement tag\n    Given b\n\n  @NF-A-01 @F-B-01 @T-A-003\n  Scenario: two\n    Given c\n";
    const result = checkFeatureTags(text);
    expect(result.ok).toBe(false);
    expect(result.failures).toHaveLength(2);
  });

  it("D-14 tests/features/platform.feature passes the tag check", () => {
    const result = checkFeatureTags(readRepoFile("tests/features/platform.feature"));
    expect(result.failures).toEqual([]);
  });

  it("D-14 test titles carry a T-ID", () => {
    expect(checkTestTitles(["T-DOC-003 something", "NF-DOC-02 other"]).ok).toBe(true);
    expect(checkTestTitles(["something without an id"]).ok).toBe(false);
  });

  it("D-14 every test in tests/unit and tests/integration carries an ID in its title", () => {
    const titles: string[] = [];
    for (const folder of ["tests/unit", "tests/integration"]) {
      const dir = path.join(repoRoot, folder);
      if (!fs.existsSync(dir)) continue;
      for (const file of fs.readdirSync(dir).filter((name) => name.endsWith(".test.ts"))) {
        const source = fs.readFileSync(path.join(dir, file), "utf8");
        for (const match of source.matchAll(/^\s*it\(\s*["`]([^"`]+)["`]/gm)) {
          titles.push(match[1] ?? "");
        }
      }
    }
    expect(titles.length).toBeGreaterThan(10);
    expect(checkTestTitles(titles).failures).toEqual([]);
  });
});
