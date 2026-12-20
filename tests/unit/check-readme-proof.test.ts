import { describe, expect, it } from "vitest";
import { checkReadmeProof } from "../../scripts/check-readme-proof.mjs";
import { readRepoFile } from "../helpers/repo-root.js";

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
    const result = checkReadmeProof({ readme: readRepoFile("README.md"), metrics: null, fileExists: () => false });
    expect(result.failures).toEqual([]);
  });
});
