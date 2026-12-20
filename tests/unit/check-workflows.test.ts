import { describe, expect, it } from "vitest";
import { checkNoMergeOrPush, collectWorkflowFiles } from "../../scripts/check-workflows.mjs";
import { repoRoot } from "../helpers/repo-root.js";

describe("only the owner merges (NF-AUT-03)", () => {
  it("T-AUT-005 a merge command, a push to main and a force push are found", () => {
    const cases: Array<[string, string]> = [
      ["merge.yml", "      - run: gh pr merge 12 --squash"],
      ["push.yml", "      - run: git push origin main"],
      ["force.yml", "      - run: git push --force-with-lease origin work"],
      ["api.yml", "      - run: gh api -X PUT repos/o/r/pulls/1/merge"],
      ["local-merge.sh", "git merge feature"],
    ];
    for (const [file, text] of cases) {
      const result = checkNoMergeOrPush([{ path: file, text }]);
      expect(result.ok, file).toBe(false);
      expect(result.failures[0]?.file).toBe(file);
    }
  });

  it("T-AUT-005 read-only commands are fine", () => {
    const text = "      - run: git log --oneline\n      - run: gh api repos/o/r/pulls/1\n      # git push is never used\n";
    expect(checkNoMergeOrPush([{ path: "ok.yml", text }]).ok).toBe(true);
  });

  it("T-AUT-005 no workflow or script in this repository merges or pushes", () => {
    const files = collectWorkflowFiles(repoRoot);
    expect(files.some((f: { path: string }) => f.path.startsWith("scripts/"))).toBe(true);
    expect(checkNoMergeOrPush(files).failures).toEqual([]);
  });
});
