import { describe, expect, it } from "vitest";
import { checkNoMergeOrPush, checkPermissions, collectWorkflowFiles } from "../../scripts/check-workflows.mjs";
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

describe("the one write exception (D-70)", () => {
  const TRAIN = ".github/workflows/train.yml";
  const job = (extra: string): string =>
    `permissions:\n  contents: read\njobs:\n  train:\n    steps: []\n  publish-models:\n    permissions:\n      contents: write\n    steps:\n      - run: |\n          git push origin "$BRANCH"${extra}\n`;

  it("T-AUT-006 train.yml may push the BRANCH variable and hold contents write in publish-models only", () => {
    expect(checkNoMergeOrPush([{ path: TRAIN, text: job("") }]).ok).toBe(true);
    expect(checkPermissions([{ path: TRAIN, text: job("") }]).ok).toBe(true);
  });

  it("T-AUT-006 the same text in another file, or any other push, is refused", () => {
    expect(checkNoMergeOrPush([{ path: ".github/workflows/other.yml", text: job("") }]).ok).toBe(false);
    expect(checkPermissions([{ path: ".github/workflows/other.yml", text: job("") }]).ok).toBe(false);
    expect(checkNoMergeOrPush([{ path: TRAIN, text: job('\n          git push origin main') }]).ok).toBe(false);
    expect(checkNoMergeOrPush([{ path: TRAIN, text: job('\n          git push --force origin "$BRANCH"') }]).ok).toBe(false);
    expect(checkNoMergeOrPush([{ path: TRAIN, text: job('\n          gh pr merge 1') }]).ok).toBe(false);
  });

  it("T-AUT-006 write permission in the train job or at the top level is refused", () => {
    const top = job("").replace("permissions:\n  contents: read", "permissions:\n  contents: write");
    expect(checkPermissions([{ path: TRAIN, text: top }]).ok).toBe(false);
    const inTrain = job("").replace("  train:\n", "  train:\n    permissions:\n      contents: write\n");
    expect(checkPermissions([{ path: TRAIN, text: inTrain }]).ok).toBe(false);
    const other = job("").replace("      contents: write", "      pull-requests: write");
    expect(checkPermissions([{ path: TRAIN, text: other }]).ok).toBe(false);
  });
});

describe("the write exception table (D-70, D-104)", () => {
  const E2E = ".github/workflows/e2e.yml";
  const proofJob = (extra: string): string =>
    `permissions:\n  contents: read\njobs:\n  e2e:\n    steps: []\n  commit-proof:\n    needs: e2e\n    permissions:\n      contents: write\n    steps:\n      - run: |\n          git push origin "$BRANCH"${extra}\n`;

  it("T-AUT-006 e2e.yml may push the BRANCH variable and hold contents write in commit-proof only", () => {
    expect(checkNoMergeOrPush([{ path: E2E, text: proofJob("") }]).ok).toBe(true);
    expect(checkPermissions([{ path: E2E, text: proofJob("") }]).ok).toBe(true);
  });

  it("T-AUT-006 the commit-proof exception does not apply to ci.yml, to another file, or to the job publish-models", () => {
    for (const other of [".github/workflows/ci.yml", ".github/workflows/datasets-check.yml", ".github/workflows/other.yml"]) {
      expect(checkNoMergeOrPush([{ path: other, text: proofJob("") }]).ok, other).toBe(false);
      expect(checkPermissions([{ path: other, text: proofJob("") }]).ok, other).toBe(false);
    }
    const wrongJob = proofJob("").replaceAll("commit-proof", "publish-models");
    expect(checkNoMergeOrPush([{ path: E2E, text: wrongJob }]).ok).toBe(false);
    expect(checkPermissions([{ path: E2E, text: wrongJob }]).ok).toBe(false);
    const trainJob = proofJob("").replaceAll("commit-proof", "publish-models");
    expect(checkNoMergeOrPush([{ path: ".github/workflows/train.yml", text: trainJob }]).ok).toBe(true);
  });

  it("T-AUT-006 a push to main, a force push or a merge in e2e.yml is refused, also inside commit-proof", () => {
    expect(checkNoMergeOrPush([{ path: E2E, text: proofJob('\n          git push origin main') }]).ok).toBe(false);
    expect(checkNoMergeOrPush([{ path: E2E, text: proofJob('\n          git push --force origin "$BRANCH"') }]).ok).toBe(false);
    expect(checkNoMergeOrPush([{ path: E2E, text: proofJob('\n          gh pr merge 1') }]).ok).toBe(false);
    expect(checkNoMergeOrPush([{ path: E2E, text: proofJob("").replace("  e2e:\n    steps: []", '  e2e:\n    steps:\n      - run: git push origin "$BRANCH"') }]).ok).toBe(false);
  });

  it("T-AUT-006 write permission in the e2e job, at the top level, or another scope is refused", () => {
    const top = proofJob("").replace("permissions:\n  contents: read", "permissions:\n  contents: write");
    expect(checkPermissions([{ path: E2E, text: top }]).ok).toBe(false);
    const inE2e = proofJob("").replace("  e2e:\n", "  e2e:\n    permissions:\n      contents: write\n");
    expect(checkPermissions([{ path: E2E, text: inE2e }]).ok).toBe(false);
    const other = proofJob("").replace("      contents: write", "      pull-requests: write");
    expect(checkPermissions([{ path: E2E, text: other }]).ok).toBe(false);
  });
});
