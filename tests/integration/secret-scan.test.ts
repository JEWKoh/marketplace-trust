import { spawnSync } from "node:child_process";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { repoRoot } from "../helpers/repo-root.js";

describe("secret scan on the repository (NF-SEC-09)", () => {
  it("T-SEC-017 the clean tree passes and the scan exits successfully", () => {
    const run = spawnSync("node", [path.join(repoRoot, "scripts", "secret-scan.mjs")], { cwd: repoRoot, encoding: "utf8" });
    expect(run.stdout + run.stderr).toMatch(/files scanned/);
    expect(run.status).toBe(0);
  });
});
