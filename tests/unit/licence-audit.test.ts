import { describe, expect, it } from "vitest";
import {
  auditLockfile,
  checkInstallScripts,
  checkPins,
  evaluateLicence,
  parseExceptions,
} from "../../scripts/licence-audit.mjs";
import { readRepoFile } from "../helpers/repo-root.js";

interface LockEntry {
  version: string;
  license?: string;
  hasInstallScript?: boolean;
}

function lockOf(entries: Record<string, LockEntry>): { packages: Record<string, LockEntry> } {
  const packages: Record<string, LockEntry> = { "": { version: "0.0.0", license: "MIT" } };
  for (const [name, entry] of Object.entries(entries)) {
    packages[`node_modules/${name}`] = entry;
  }
  return { packages };
}

describe("licence audit (NF-LIC-01)", () => {
  it("T-LIC-001 MIT and OR expressions with one allowed side pass", () => {
    expect(evaluateLicence("MIT").ok).toBe(true);
    expect(evaluateLicence("(MIT OR GPL-3.0-only)").ok).toBe(true);
    expect(evaluateLicence("Apache-2.0 AND MIT").ok).toBe(true);
    const result = auditLockfile(
      lockOf({ a: { version: "1.0.0", license: "MIT" }, b: { version: "1.0.0", license: "(ISC OR GPL-2.0-only)" } }),
      { exceptions: [] },
    );
    expect(result.ok).toBe(true);
    expect(result.failures).toEqual([]);
  });

  it("T-LIC-002 WITH, UNLICENSED, SEE LICENSE IN, unparsable and missing fields fail closed", () => {
    expect(evaluateLicence("Apache-2.0 WITH LLVM-exception").ok).toBe(false);
    expect(evaluateLicence("UNLICENSED").ok).toBe(false);
    expect(evaluateLicence("SEE LICENSE IN LICENSE.txt").ok).toBe(false);
    expect(evaluateLicence("MIT AND").ok).toBe(false);
    expect(evaluateLicence("MIT AND GPL-3.0-only").ok).toBe(false);
    expect(evaluateLicence(undefined).ok).toBe(false);
    const lock = lockOf({
      withExc: { version: "1.0.0", license: "Apache-2.0 WITH LLVM-exception" },
      unlicensed: { version: "1.0.0", license: "UNLICENSED" },
      missing: { version: "1.0.0" },
    });
    const result = auditLockfile(lock, { exceptions: [] });
    expect(result.ok).toBe(false);
    expect(result.failures.map((f: { name: string }) => f.name).sort()).toEqual(["missing", "unlicensed", "withExc"]);
  });

  it("T-LIC-003 a named exception passes and is listed", () => {
    const lock = lockOf({ "@img/sharp-libvips-linux-x64": { version: "1.2.0", license: "LGPL-3.0-or-later" } });
    const exceptions = [{ id: "X-01", patterns: ["@img/sharp-libvips-*"] }];
    const result = auditLockfile(lock, { exceptions });
    expect(result.ok).toBe(true);
    expect(result.exceptionsUsed).toEqual([{ id: "X-01", name: "@img/sharp-libvips-linux-x64", license: "LGPL-3.0-or-later" }]);
    const without = auditLockfile(lock, { exceptions: [] });
    expect(without.ok).toBe(false);
  });

  it("T-LIC-003 exception records are read from DECISIONS.md section 3", () => {
    const exceptions = parseExceptions(readRepoFile("DECISIONS.md"));
    const ids = exceptions.map((e: { id: string }) => e.id);
    expect(ids).toEqual(["X-01", "X-02", "X-03", "X-04", "X-05", "X-06", "X-07", "X-08"]);
    const lightning = exceptions.find((e: { id: string }) => e.id === "X-02");
    expect(lightning?.patterns).toContain("lightningcss-*");
  });
});

describe("package rules (NF-LIC-03)", () => {
  it("T-LIC-005 a caret range fails and exact versions pass", () => {
    const bad = checkPins({ dependencies: { zod: "^4.6.7" }, devDependencies: { vitest: "5.1.2", typescript: "~7.0.2" } });
    expect(bad.ok).toBe(false);
    expect(bad.failures.map((f: { name: string }) => f.name).sort()).toEqual(["typescript", "zod"]);
    const good = checkPins({ dependencies: { zod: "4.6.7" }, devDependencies: { vitest: "5.1.2" } });
    expect(good.ok).toBe(true);
  });

  it("T-LIC-006 an install script that is not in the list fails", () => {
    const lock = lockOf({
      fsevents: { version: "2.3.3", license: "MIT", hasInstallScript: true },
      sneaky: { version: "1.0.0", license: "MIT", hasInstallScript: true },
    });
    const result = checkInstallScripts(lock, { fsevents: "macOS only file watching binary" });
    expect(result.ok).toBe(false);
    expect(result.failures.map((f: { name: string }) => f.name)).toEqual(["sneaky"]);
    expect(checkInstallScripts(lock, { fsevents: "reason", sneaky: "reason" }).ok).toBe(true);
  });
});
