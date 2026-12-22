import { describe, expect, it } from "vitest";
import { checkProofSteps, checkReadmeProof, checkRelativeLinks, lineCount } from "../../scripts/check-readme-proof.mjs";
import fs from "node:fs";
import path from "node:path";
import { readRepoFile, repoRoot } from "../helpers/repo-root.js";

/** Texts of the repository files, besides metrics.json, that a README or docs number may come from. */
const realSources = (): string[] => {
  const read = (relative: string): string | null => (fs.existsSync(path.join(repoRoot, relative)) ? readRepoFile(relative) : null);
  const modelFiles = fs.readdirSync(path.join(repoRoot, "trust", "models")).filter((f) => f.endsWith(".json"));
  return [...modelFiles.map((f) => read(`trust/models/${f}`)), read("trust/redteam/report.md"), read("DECISIONS.md"), read("DATA.md")].filter((x): x is string => x !== null);
};

const withProof = (proof: string): string => `# Title\n\nIntro with 12 services.\n\n## Proof\n\n${proof}\n\n## Next\n\nText.\n`;

describe("README proof check (NF-DOC-01)", () => {
  it("T-DOC-001 a README that names a missing image fails", () => {
    const readme = withProof("![Flow](docs/proof/flow.png)");
    const result = checkReadmeProof({ readme, metrics: null, fileExists: () => false });
    expect(result.ok).toBe(false);
    expect(result.failures.join(" ")).toMatch(/docs\/proof\/flow\.png/);
    expect(checkReadmeProof({ readme, metrics: { f1: 0.9 }, fileExists: (p: string) => p === "docs/proof/flow.png" }).ok).toBe(true);
  });

  it("T-DOC-002 a number that is not in metrics.json fails", () => {
    const readme = withProof("Macro F1 is 0.93 and recall is 87%.");
    const missing = checkReadmeProof({ readme, metrics: { f1: 0.91, recall: 0.87 }, fileExists: () => true });
    expect(missing.ok).toBe(false);
    expect(missing.failures.join(" ")).toMatch(/0\.93/);
    expect(missing.failures.join(" ")).not.toMatch(/87%/);
    const present = checkReadmeProof({ readme, metrics: { nested: { f1: 0.93 }, recall: 0.87 }, fileExists: () => true });
    expect(present.ok).toBe(true);
  });

  it("T-DOC-002 numbers without a metrics file fail", () => {
    expect(checkReadmeProof({ readme: withProof("Accuracy 0.97."), metrics: null, fileExists: () => true }).ok).toBe(false);
  });

  it("T-DOC-002 the README says Proof: not added yet until proof files exist", () => {
    const stated = withProof("Proof: not added yet.");
    expect(checkReadmeProof({ readme: stated, metrics: null, fileExists: () => false }).ok).toBe(true);
    const silent = withProof("Some text.");
    expect(checkReadmeProof({ readme: silent, metrics: null, fileExists: () => false }).ok).toBe(false);
  });

  it("T-DOC-001 the real README passes", () => {
    const metrics = JSON.parse(readRepoFile("docs/proof/metrics.json"));
    const result = checkReadmeProof({ readme: readRepoFile("README.md"), metrics, fileExists: (relative: string) => fs.existsSync(path.join(repoRoot, relative)), sources: realSources() });
    expect(result.failures).toEqual([]);
  });
});

const specWithTable = (rows: string[]): string => `## 22. Other\n\nText.\n\n## 23. Proof script\n\n| Step | What happens | Services involved |\n|---|---|---|\n${rows.join("\n")}\n\nNot verified: text.\n\n## 24. Next\n`;
const rows = Array.from({ length: 12 }, (_, i) => `| ${i + 1} | Thing ${i + 1} happens | web |`);
const stepsFor = (count: number): Array<{ step: number; name: string; what: string }> =>
  Array.from({ length: count }, (_, i) => ({ step: i + 1, name: `${String(i + 1).padStart(2, "0")}-thing-${i + 1}`, what: `Thing ${i + 1} happens` }));
const linked = "See [SPEC.md section 23](SPEC.md#23-proof-script).";

describe("proof script and captions (NF-DOC-04, NF-DOC-05)", () => {
  it("T-DOC-007 a fraud figure or image without the word synthetic in its caption fails", () => {
    const image = withProof("![Fraud flow screenshot](docs/proof/fraud.png)");
    const imageResult = checkReadmeProof({ readme: image, metrics: { f1: 0.9 }, fileExists: () => true });
    expect(imageResult.ok).toBe(false);
    expect(imageResult.failures.join(" ")).toMatch(/synthetic/);
    const figure = withProof("Fraud recall is 0.88 on the test split.");
    const figureResult = checkReadmeProof({ readme: figure, metrics: { recall: 0.88 }, fileExists: () => true });
    expect(figureResult.ok).toBe(false);
    expect(figureResult.failures.join(" ")).toMatch(/synthetic/);
    const captioned = withProof("Fraud recall is 0.88 on synthetic data.\n\n![Fraud, synthetic data](docs/proof/fraud.png)");
    expect(checkReadmeProof({ readme: captioned, metrics: { recall: 0.88 }, fileExists: () => true }).ok).toBe(true);
  });

  it("T-DOC-008 the 12 step names match the table in SPEC.md section 23 in order", () => {
    const spec = specWithTable(rows);
    expect(checkProofSteps({ spec, steps: stepsFor(12) }).ok).toBe(true);
    expect(checkProofSteps({ spec, steps: stepsFor(11) }).ok).toBe(false);
    const swapped = stepsFor(12);
    [swapped[2], swapped[3]] = [swapped[3] as (typeof swapped)[number], swapped[2] as (typeof swapped)[number]];
    expect(checkProofSteps({ spec, steps: swapped }).ok).toBe(false);
    const renamed = stepsFor(12).map((s) => (s.step === 5 ? { ...s, what: "Something else" } : s));
    expect(checkProofSteps({ spec, steps: renamed }).failures.join(" ")).toMatch(/step 5/i);
    const unnamed = stepsFor(12).map((s) => (s.step === 7 ? { ...s, name: "no-number" } : s));
    expect(checkProofSteps({ spec, steps: unnamed }).ok).toBe(false);
    const result = checkReadmeProof({ readme: withProof(linked), metrics: {}, fileExists: () => true, spec, steps: stepsFor(11) });
    expect(result.ok).toBe(false);
  });

  it("T-DOC-008 the real steps file matches the real SPEC.md and the e2e spec uses it for every screenshot", () => {
    const steps = JSON.parse(readRepoFile("tests/e2e/proof-steps.json"));
    expect(checkProofSteps({ spec: readRepoFile("SPEC.md"), steps }).failures).toEqual([]);
    const spec = readRepoFile("tests/e2e/proof-script.spec.ts");
    expect(spec).toContain("proof-steps.json");
    expect(spec.match(/proofShot\(/g)?.length ?? 0).toBeGreaterThanOrEqual(12);
  });

  it("T-DOC-009 a README that does not link SPEC.md section 23 fails", () => {
    const spec = specWithTable(rows);
    const missing = checkReadmeProof({ readme: withProof("No link here."), metrics: {}, fileExists: () => true, spec, steps: stepsFor(12) });
    expect(missing.ok).toBe(false);
    expect(missing.failures.join(" ")).toMatch(/SPEC\.md section 23/);
    expect(checkReadmeProof({ readme: withProof(linked), metrics: {}, fileExists: () => true, spec, steps: stepsFor(12) }).ok).toBe(true);
  });

  it("T-DOC-009 the real README links SPEC.md section 23", () => {
    expect(readRepoFile("README.md")).toMatch(/\]\((?:\.\/)?SPEC\.md#23-proof-script\)/);
    const result = checkReadmeProof({
      readme: readRepoFile("README.md"),
      metrics: JSON.parse(readRepoFile("docs/proof/metrics.json")),
      fileExists: () => true,
      sources: realSources(),
      spec: readRepoFile("SPEC.md"),
      steps: JSON.parse(readRepoFile("tests/e2e/proof-steps.json")),
    });
    expect(result.failures).toEqual([]);
  });

  it("T-DOC-010 step 9 is the real model result and is never called held", () => {
    const steps = JSON.parse(readRepoFile("tests/e2e/proof-steps.json"));
    expect(steps.find((s: { step: number }) => s.step === 9).name).toBe("09-fraud-order-synthetic-result");
    for (const file of ["tests/e2e/proof-steps.json", "tests/e2e/proof-script.spec.ts", "tests/e2e/proof-helpers.ts", "README.md", "docs/PROOF.md", "SPEC.md"]) {
      expect(readRepoFile(file)).not.toContain("09-fraud-order-under-review-synthetic");
    }
    expect(steps.find((s: { step: number }) => s.step === 9).what).not.toMatch(/Under review/);
    expect(readRepoFile("docs/PROOF.md")).toContain("the result of the real model, reported as it is");
  });

  it("T-DOC-010 step 8 counts Not published as held", () => {
    const spec = readRepoFile("tests/e2e/proof-script.spec.ts");
    expect(spec).toContain('const held = status === "Status: Under review" || status === "Status: Not published";');
    expect(spec).toContain("if (held) expect(visible).toBe(0);");
  });
});

const withLimits = (text: string): string => `# Title\n\n## Known limitations\n\n${text}\n\n## Next\n\nText.\n`;
const noPages = { metrics: { recall: 0.5667 }, fileExists: () => true };

describe("docs pages and README limitations (K-9.5.3)", () => {
  it("T-DOC-012 an image of docs/PROOF.md is found relative to the page and a missing one fails", () => {
    const page = { path: "docs/PROOF.md", text: "![Step](proof/screenshots/a.png)" };
    const found = checkReadmeProof({ readme: "# R", ...noPages, fileExists: (p: string) => p === "docs/proof/screenshots/a.png", pages: [page] });
    expect(found.failures).toEqual([]);
    const missing = checkReadmeProof({ readme: "# R", ...noPages, fileExists: () => false, pages: [page] });
    expect(missing.failures.join(" ")).toMatch(/docs\/PROOF\.md: image does not exist: proof\/screenshots\/a\.png/);
  });

  it("T-DOC-012 a number of docs/LIMITATIONS.md must be in metrics.json or another repository file", () => {
    const page = { path: "docs/LIMITATIONS.md", text: "Recall is 0.5667 and the gain is 0.04 and the invented one is 0.77." };
    const result = checkReadmeProof({ readme: "# R", ...noPages, pages: [page], sources: ["beats the baseline by about 0.04."] });
    expect(result.ok).toBe(false);
    expect(result.failures.join(" ")).toMatch(/0\.77/);
    expect(result.failures.join(" ")).not.toMatch(/0\.5667|0\.04/);
    expect(checkReadmeProof({ readme: "# R", ...noPages, pages: [{ ...page, text: "Recall 0.5667, WCAG 2.2." }] }).ok).toBe(true);
  });

  it("T-DOC-012 a docs page that does not exist fails", () => {
    expect(checkReadmeProof({ readme: "# R", ...noPages, pages: [{ path: "docs/PROOF.md", text: null }] }).failures.join(" ")).toMatch(/docs\/PROOF\.md does not exist/);
  });

  it("T-DOC-012 a fraud figure on docs/PROOF.md needs the word synthetic", () => {
    const page = { path: "docs/PROOF.md", text: "Fraud recall is 0.5667.", fraudCaptions: true };
    expect(checkReadmeProof({ readme: "# R", ...noPages, pages: [page] }).failures.join(" ")).toMatch(/synthetic/);
  });

  it("T-DOC-012 a number in the README Known limitations section must exist in the repository", () => {
    const bad = checkReadmeProof({ readme: withLimits("- Recall is 0.91."), ...noPages });
    expect(bad.failures.join(" ")).toMatch(/Known limitations: number 0\.91/);
    expect(checkReadmeProof({ readme: withLimits("- Recall is 0.5667."), ...noPages }).ok).toBe(true);
    expect(checkReadmeProof({ readme: withLimits("- Fraud recall is 0.5667."), ...noPages }).failures.join(" ")).toMatch(/synthetic/);
  });

  it("T-DOC-012 the real docs pages and README pass with the real sources", () => {
    const read = (relative: string): string | null => (fs.existsSync(path.join(repoRoot, relative)) ? readRepoFile(relative) : null);
    const modelFiles = fs.readdirSync(path.join(repoRoot, "trust", "models")).filter((f) => f.endsWith(".json"));
    const sources = [...modelFiles.map((f) => read(`trust/models/${f}`)), read("trust/redteam/report.md"), read("DECISIONS.md"), read("DATA.md")].filter((t): t is string => t !== null);
    const result = checkReadmeProof({
      readme: readRepoFile("README.md"),
      metrics: JSON.parse(readRepoFile("docs/proof/metrics.json")),
      fileExists: (relative: string) => fs.existsSync(path.join(repoRoot, relative)),
      pages: [
        { path: "docs/PROOF.md", text: read("docs/PROOF.md"), fraudCaptions: true },
        { path: "docs/LIMITATIONS.md", text: read("docs/LIMITATIONS.md") },
        { path: "docs/ARCHITECTURE.md", text: read("docs/ARCHITECTURE.md") },
        { path: "docs/RUN-LOCALLY.md", text: read("docs/RUN-LOCALLY.md") },
        { path: "docs/TESTING.md", text: read("docs/TESTING.md") },
      ],
      sources,
    });
    expect(result.failures).toEqual([]);
  });

  it("T-DOC-012 a README with more than 70 lines fails", () => {
    const lines = (n: number): string => `${"line\n".repeat(n)}`;
    expect(lineCount(lines(70))).toBe(70);
    expect(checkReadmeProof({ readme: lines(70), ...noPages }).failures.join(" ")).not.toMatch(/lines, at most 70/);
    expect(checkReadmeProof({ readme: lines(71), ...noPages }).failures.join(" ")).toMatch(/71 lines, at most 70/);
  });

  it("T-DOC-012 the real README has 70 lines or fewer", () => {
    expect(lineCount(readRepoFile("README.md"))).toBeLessThanOrEqual(70);
  });

  it("T-DOC-012 a number in the README Honest limits section must exist in the repository", () => {
    const limits = (text: string): string => `# Title\n\n## Honest limits\n\n${text}\n\n## Next\n\nText.\n`;
    expect(checkReadmeProof({ readme: limits("- Recall is 0.91."), ...noPages }).failures.join(" ")).toMatch(/Honest limits: number 0\.91/);
    expect(checkReadmeProof({ readme: limits("- Recall is 0.5667."), ...noPages }).ok).toBe(true);
  });

  it("T-DOC-012 a missing image or an unknown number in the three moved docs pages fails", () => {
    for (const name of ["ARCHITECTURE", "RUN-LOCALLY", "TESTING"]) {
      const page = { path: `docs/${name}.md`, text: "![x](proof/screenshots/a.png) Recall 0.91." };
      const failures = checkReadmeProof({ readme: "# R", ...noPages, fileExists: () => false, pages: [page] }).failures.join(" ");
      expect(failures).toContain(`docs/${name}.md: image does not exist`);
      expect(failures).toContain(`docs/${name}.md: number 0.91`);
    }
  });

  it("T-DOC-012 relative links must point to a file and a heading that exist", () => {
    const files: Record<string, string> = { "SPEC.md": "# S\n\n## 23. Proof script\n", "docs/A.md": "# A\n" };
    const read = (p: string): string | null => files[p] ?? null;
    const ok = checkRelativeLinks({ pages: [{ path: "README.md", text: "[a](docs/A.md) [s](SPEC.md#23-proof-script) [w](https://x.test/y) ![i](nope.png)" }, { path: "docs/A.md", text: "[b](../SPEC.md) [c](#a)" }], read });
    expect(ok.failures).toEqual([]);
    const bad = checkRelativeLinks({ pages: [{ path: "README.md", text: "[a](docs/B.md) [s](SPEC.md#nope) [t](#missing)" }], read });
    expect(bad.failures).toHaveLength(3);
  });

  it("T-DOC-012 every relative link of the real README and docs pages is valid", () => {
    const pages = ["README.md", ...fs.readdirSync(path.join(repoRoot, "docs")).filter((f) => f.endsWith(".md")).map((f) => `docs/${f}`)].map((p) => ({ path: p, text: readRepoFile(p) }));
    const read = (p: string): string | null => (fs.existsSync(path.join(repoRoot, p)) ? (fs.statSync(path.join(repoRoot, p)).isFile() ? readRepoFile(p) : "") : null);
    expect(checkRelativeLinks({ pages, read }).failures).toEqual([]);
  });
});
