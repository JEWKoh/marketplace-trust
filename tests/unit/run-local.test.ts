import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { readRepoFile, repoRoot } from "../helpers/repo-root.js";

describe("run-local script (K-9.5.1)", () => {
  it("T-DOC-011 scripts/run-local.sh exists and is executable", () => {
    const file = path.join(repoRoot, "scripts", "run-local.sh");
    expect(fs.existsSync(file)).toBe(true);
    expect(fs.statSync(file).mode & 0o111).not.toBe(0);
    expect(readRepoFile("scripts/run-local.sh").startsWith("#!/usr/bin/env bash\n")).toBe(true);
  });

  it("T-DOC-011 git records the script with the executable mode 100755", () => {
    const listed = execFileSync("git", ["ls-files", "-s", "scripts/run-local.sh"], { cwd: repoRoot, encoding: "utf8" });
    expect(listed.startsWith("100755 ")).toBe(true);
  });

  it("T-DOC-011 .gitignore lists .local/ so the generated tokens are never committed", () => {
    const lines = readRepoFile(".gitignore").split("\n").map((line) => line.trim());
    expect(lines).toContain(".local/");
  });

  it("T-DOC-011 the README is written for visitors and fits in 120 lines", () => {
    const readme = readRepoFile("README.md");
    expect(readme).not.toContain("Nothing can be run yet");
    expect(readme).not.toContain("Use Kiro Pro");
    expect(readme.replace(/\n+$/, "").split("\n").length).toBeLessThanOrEqual(120);
    expect(readme).toContain("scripts/run-local.sh up");
    expect(readme).toContain("docs/PROOF.md");
    expect(readme).toContain("docs/LIMITATIONS.md");
    expect(readme).toContain("docs/BUILD-PROCESS.md");
  });

  it("T-DOC-011 the owner material moved to docs/ and was not deleted", () => {
    expect(readRepoFile("docs/BUILD-PROCESS.md")).toContain("Use Kiro Pro");
    expect(readRepoFile("docs/BUILD-PROCESS.md")).not.toContain("Nothing can be run yet");
    expect(readRepoFile("docs/PROOF.md").match(/!\[/g)?.length).toBe(12);
    expect(readRepoFile("docs/LIMITATIONS.md").match(/^- /gm)?.length).toBe(17);
  });
});
