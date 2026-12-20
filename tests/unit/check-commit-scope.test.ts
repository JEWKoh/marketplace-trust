import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { checkCommitRange, serviceOf } from "../../scripts/check-commit-scope.mjs";
import { makeTree, removeTrees } from "../helpers/temp-tree.js";

afterEach(removeTrees);

function git(cwd: string, ...args: string[]): string {
  return execFileSync(
    "git",
    ["-c", "user.name=fixture", "-c", "user.email=fixture@example.invalid", "-c", "commit.gpgsign=false", ...args],
    { cwd, encoding: "utf8" },
  );
}

function commit(cwd: string, files: Record<string, string>, message: string): void {
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(cwd, file)), { recursive: true });
    fs.writeFileSync(path.join(cwd, file), text);
  }
  git(cwd, "add", "--all");
  git(cwd, "commit", "--quiet", "-m", message);
}

describe("one service per commit (NF-PRC-01)", () => {
  it("T-PRC-001 a commit that changes two services fails and one service passes", () => {
    const cwd = makeTree({ "README.md": "start\n" });
    git(cwd, "init", "--quiet", "--initial-branch=main");
    git(cwd, "add", "--all");
    git(cwd, "commit", "--quiet", "-m", "chore(repo): start");
    const base = git(cwd, "rev-parse", "HEAD").trim();
    commit(cwd, { "identity/src/a.ts": "1", "contracts/errors.ts": "1" }, "feat(identity): one [K-2.2.2]");
    expect(checkCommitRange(`${base}..HEAD`, { cwd }).ok).toBe(true);
    commit(cwd, { "identity/src/b.ts": "1", "catalog/src/b.ts": "1" }, "feat(identity): two [K-2.2.2]");
    const result = checkCommitRange(`${base}..HEAD`, { cwd });
    expect(result.ok).toBe(false);
    expect(result.failures).toHaveLength(1);
    expect(result.failures[0]?.services).toEqual(["catalog", "identity"]);
  });

  it("T-PRC-001 files outside a service folder belong to no service", () => {
    expect(serviceOf("web/src/app/page.tsx")).toBe("web");
    expect(serviceOf("trust/src/main.py")).toBe("trust");
    expect(serviceOf("scripts/check-docs.mjs")).toBeNull();
    expect(serviceOf("contracts/errors.ts")).toBeNull();
    expect(serviceOf("tests/e2e/flow.spec.ts")).toBeNull();
  });
});
