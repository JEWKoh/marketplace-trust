import { describe, expect, it } from "vitest";
import { checkProofSteps, checkReadmeProof, checkReadmeStructure, checkRelativeLinks, lineCount, README_MAX_LINES, README_SECTIONS } from "../../scripts/check-readme-proof.mjs";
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
    const result = checkReadmeProof({ readme: readRepoFile("README.md"), metrics, fileExists: (relative: string) => fs.existsSync(path.join(repoRoot, relative)), sources: realSources(), structure: true });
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
      structure: true,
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
      structure: true,
    });
    expect(result.failures).toEqual([]);
  });

  it("T-DOC-012 a README with more than 120 lines fails", () => {
    const lines = (n: number): string => `${"line\n".repeat(n)}`;
    expect(README_MAX_LINES).toBe(120);
    expect(lineCount(lines(120))).toBe(120);
    expect(checkReadmeProof({ readme: lines(120), ...noPages }).failures.join(" ")).not.toMatch(/lines, at most 120/);
    expect(checkReadmeProof({ readme: lines(121), ...noPages }).failures.join(" ")).toMatch(/121 lines, at most 120/);
  });

  it("T-DOC-012 the real README has 120 lines or fewer", () => {
    expect(lineCount(readRepoFile("README.md"))).toBeLessThanOrEqual(120);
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

const RUN = "[run 123](https://github.com/JEWKoh/marketplace-trust/actions/runs/123)";
const SECTION_TEXT: Record<string, string> = { Contents: "[x](#about)", "Known limitations": "- Small models." };
/** A README that follows the standard. Pass names to leave out and a map of replacement section texts. */
const standardReadme = (options: { omit?: string[]; texts?: Record<string, string>; status?: string; order?: string[]; extra?: string } = {}): string => {
  const names = options.order ?? README_SECTIONS.map((section) => section.name);
  const omit = options.omit ?? [];
  const body = names
    .filter((name) => !omit.includes(name))
    .map((name) => {
      const text = options.texts?.[name] ?? (name === "Contents" ? names.filter((n) => n !== "Contents" && !omit.includes(n)).map((n) => `[${n}](#${n.toLowerCase().replace(/[^a-z0-9 ]/g, "").replace(/ /g, "-")})`).join(" \u00b7 ") : (SECTION_TEXT[name] ?? "Text."));
      return `## ${name}\n\n${text}\n`;
    })
    .join("\n");
  return `# marketplace-trust\n\nOne sentence.\n\n${options.status ?? `**Status:** end-to-end tests passed (${RUN}).`}\n${options.extra ?? ""}\n${body}`;
};

describe("README standard (shape of the README)", () => {
  it("T-DOC-013 a README that follows the standard passes and the real README follows it", () => {
    expect(checkReadmeStructure(standardReadme()).failures).toEqual([]);
    expect(checkReadmeStructure(readRepoFile("README.md")).failures).toEqual([]);
  });

  it("T-DOC-013 each required section must be present", () => {
    for (const name of ["Contents", "About", "Features", "Tech stack", "Project structure", "Getting started", "Tests and proof", "Known limitations", "License", "Author"]) {
      expect(checkReadmeStructure(standardReadme({ omit: [name] })).failures.join(" ")).toContain(`missing the required section '${name}'`);
    }
  });

  it("T-DOC-013 the optional sections may be left out", () => {
    const optional = README_SECTIONS.filter((section) => !section.required).map((section) => section.name);
    expect(optional).toEqual(["Architecture", "Security", "What's next", "Acknowledgements"]);
    expect(checkReadmeStructure(standardReadme({ omit: optional })).failures).toEqual([]);
  });

  it("T-DOC-013 sections out of order fail, also the optional ones", () => {
    const names = README_SECTIONS.map((section) => section.name);
    const swap = (a: string, b: string): string[] => names.map((n) => (n === a ? b : n === b ? a : n));
    expect(checkReadmeStructure(standardReadme({ order: swap("Features", "Tech stack") })).failures.join(" ")).toMatch(/out of order/);
    expect(checkReadmeStructure(standardReadme({ order: swap("Architecture", "Security") })).failures.join(" ")).toMatch(/out of order/);
    expect(checkReadmeStructure(standardReadme({ order: swap("Acknowledgements", "License") })).failures.join(" ")).toMatch(/out of order/);
  });

  it("T-DOC-013 Honest limits is accepted for Known limitations, an unknown or misspelt heading is not", () => {
    const texts = standardReadme().replace("## Known limitations", "## Honest limits").replace("(#known-limitations)", "(#honest-limits)");
    expect(checkReadmeStructure(texts).failures).toEqual([]);
    expect(checkReadmeStructure(standardReadme().replace("## License", "## Licence")).failures.join(" ")).toMatch(/'Licence' is not in the standard list/);
    expect(checkReadmeStructure(standardReadme().replace("# marketplace-trust", "# Something")).failures.join(" ")).toMatch(/must start with the heading/);
  });

  it("T-DOC-013 the Contents section is one line of links that names every section", () => {
    expect(checkReadmeStructure(standardReadme({ texts: { Contents: "[About](#about) and [Features](#features)" } })).failures.join(" ")).toMatch(/separated by/);
    const failures = checkReadmeStructure(standardReadme({ texts: { Contents: "[About](#about) \u00b7 [Features](#features)" } })).failures.join(" ");
    expect(failures).toContain("Contents does not link the section 'Author'");
    expect(failures).not.toContain("Contents does not link the section 'About'");
  });

  it("T-DOC-013 a section has at most 12 lines and code blocks do not count", () => {
    const lines = (n: number): string => Array.from({ length: n }, (_, i) => `- item ${i}`).join("\n");
    expect(checkReadmeStructure(standardReadme({ texts: { Features: lines(11) } })).failures).toEqual([]);
    expect(checkReadmeStructure(standardReadme({ texts: { Features: lines(12) } })).failures.join(" ")).toMatch(/'Features' has 13 lines, at most 12/);
    expect(checkReadmeStructure(standardReadme({ texts: { Features: lines(12).split("\n").slice(0, 8).join("\n") } })).failures).toEqual([]);
    const code = `\`\`\`text\n${Array.from({ length: 30 }, () => "box").join("\n")}\n\`\`\``;
    expect(checkReadmeStructure(standardReadme({ texts: { Architecture: `${code}\n\nSummary.` } })).failures).toEqual([]);
  });

  it("T-DOC-013 a Status line that claims a test run needs a linked run with the same id", () => {
    expect(checkReadmeStructure(standardReadme({ status: "**Status:** end-to-end tests passed." })).failures.join(" ")).toMatch(/must link it as \[run <id>\]/);
    expect(checkReadmeStructure(standardReadme({ status: "**Status:** tests passed ([run 1](https://github.com/o/r/actions/runs/2))." })).failures.join(" ")).toMatch(/must link it/);
    expect(checkReadmeStructure(standardReadme({ status: `**Status:** CI is green (${RUN}).` })).failures).toEqual([]);
    expect(checkReadmeStructure(standardReadme({ status: "**Status:** a demo you run yourself." })).failures).toEqual([]);
    expect(checkReadmeStructure(standardReadme({ status: "A line." }).replace("A line.", "")).failures.join(" ")).toMatch(/needs a '\*\*Status:\*\*' line/);
  });

  it("T-DOC-014 a Status line with a result word needs a link to a run of this repository", () => {
    const base = "https://github.com/JEWKoh/marketplace-trust/actions/runs/";
    for (const word of ["passing", "passed", "green", "tested", "ran", "proof", "proven", "verified", "works", "working", "complete", "built"]) {
      const bare = checkReadmeStructure(standardReadme({ status: `**Status:** the demo ${word} here.` })).failures.join(" ");
      expect(bare, word).toMatch(/must link a run/);
      const linked = checkReadmeStructure(standardReadme({ status: `**Status:** the demo ${word} here ([run 77](${base}77)).` })).failures;
      expect(linked, word).toEqual([]);
    }
    expect(checkReadmeStructure(standardReadme({ status: "**Status:** a link to another repository (https://github.com/o/r/actions/runs/5) is built." })).failures.join(" ")).toMatch(/must link a run/);
  });

  it("T-DOC-014 a Status line without a result word needs no run link", () => {
    expect(checkReadmeStructure(standardReadme({ status: "**Status:** a demo you run yourself, nothing is hosted." })).failures).toEqual([]);
  });

  it("T-DOC-013 the phrases about opening a site or an author are refused", () => {
    expect(checkReadmeStructure(standardReadme({ extra: "The reviewer did not open that site.\n" })).failures.join(" ")).toContain("did not open that site");
    expect(checkReadmeStructure(standardReadme({ extra: "The author opened the page.\n" })).failures.join(" ")).toContain("The author opened");
    expect(checkReadmeStructure(standardReadme({ extra: "A person opened the page.\n" })).failures).toEqual([]);
  });

  it("T-DOC-013 an em dash, a decision id, a task id or a Part number is refused", () => {
    expect(checkReadmeStructure(standardReadme({ extra: "A \u2014 B.\n" })).failures.join(" ")).toMatch(/em dash/);
    for (const text of ["See D-109.", "Task K-9.5.7.", "Built in Part 9."]) {
      expect(checkReadmeStructure(standardReadme({ extra: `${text}\n` })).failures.join(" ")).toMatch(/decision, task or Part/);
    }
  });

  it("T-DOC-013 the structure rules run through checkReadmeProof only when asked, and a fraud caption is needed in the intro", () => {
    expect(checkReadmeProof({ readme: "# R", ...noPages }).ok).toBe(true);
    expect(checkReadmeProof({ readme: "# R", ...noPages, structure: true }).failures.join(" ")).toMatch(/must start with the heading/);
    const intro = standardReadme({ extra: "![Fraud flow](docs/a.png)\n" });
    expect(checkReadmeProof({ readme: intro, ...noPages, structure: true }).failures.join(" ")).toMatch(/captioned synthetic/);
    expect(checkReadmeProof({ readme: standardReadme({ extra: "![Fraud flow, synthetic](docs/a.png)\n" }), ...noPages, structure: true }).failures).toEqual([]);
  });

  it("T-DOC-013 a number in the Tests and proof section must be in metrics.json and the section name is accepted", () => {
    const readme = (text: string): string => standardReadme({ texts: { "Tests and proof": text } });
    expect(checkReadmeProof({ readme: readme("Recall 0.91."), ...noPages }).failures.join(" ")).toMatch(/Number 0\.91 is not in docs\/proof\/metrics\.json/);
    expect(checkReadmeProof({ readme: readme("Recall 0.5667."), ...noPages }).failures).toEqual([]);
  });
});
