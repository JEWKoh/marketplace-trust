import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { checkFeatureTags, checkTestTitles } from "../../../scripts/check-docs.mjs";
import { formatLogLine, logFields } from "../../src/domain/log.js";
import { repoRoot } from "../../../tests/helpers/repo-root.js";

const communityRoot = path.resolve(import.meta.dirname, "..", "..");

function listFiles(dir: string, found: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) listFiles(full, found);
    else found.push(full);
  }
  return found;
}

const range = (prefix: string, from: number, to: number): string[] =>
  Array.from({ length: to - from + 1 }, (_unused, index) => `${prefix}-${String(from + index).padStart(3, "0")}`);

/** The test IDs of tasks K-6.2.1 and K-6.4.1 (SPEC.md section 2, batches 6.2 and 6.4). */
const requiredTests = [
  ...range("T-COM", 1, 13),
  ...range("T-COM", 14, 31),
  ...range("T-COM", 32, 35),
  ...range("T-SEC", 1, 10),
  ...range("T-SEC", 20, 21),
  ...range("T-SEC", 28, 29),
  ...range("T-SEC", 32, 33),
  ...range("T-ZT", 1, 13),
  ...range("T-FS", 1, 4),
  ...range("T-OBS", 1, 6),
  ...range("T-DAT", 5, 7),
  ...range("T-COD", 1, 2),
  "T-COD-004",
];
const requiredRequirements = [
  ...["F-COM-01", "F-COM-02", "F-COM-03", "F-COM-10"],
  ...["F-COM-04", "F-COM-05", "F-COM-06", "F-COM-07", "F-COM-08", "F-COM-09", "F-COM-11"],
  ...Array.from({ length: 5 }, (_unused, index) => `NF-SEC-0${index + 1}`),
];

const sourceFiles = listFiles(path.join(communityRoot, "src")).filter((f) => f.endsWith(".ts"));
const read = (file: string): string => fs.readFileSync(file, "utf8");
const rel = (file: string): string => path.relative(communityRoot, file).split(path.sep).join("/");

describe("static checks on the community source", () => {
  it("T-ZT-002: [community] tokens are compared with timingSafeEqual and never with ===", () => {
    const text = read(path.join(communityRoot, "src", "routes", "service-auth.ts"));
    expect(text).toContain("timingSafeEqual");
    expect(text).not.toMatch(/token\s*[!=]==|[!=]==\s*token/i);
  });

  it("T-ZT-013: [community] there is no bypass flag", () => {
    const pattern = /bypass|skip[_-]?auth|disable[_-]?auth|no[_-]?auth|insecure|allow[_-]?all|AUTH_OFF/i;
    const hits = sourceFiles.filter((f) => pattern.test(read(f))).map(rel);
    expect(hits).toEqual([]);
  });

  it("T-SEC-004: [community] no SQL string is joined from variables", () => {
    const sqlWord = /\b(select|insert|update|delete|create|alter|drop|set)\b[^;\n]*\b(from|into|table|set|where|schema|search_path|config)\b/i;
    const offenders: string[] = [];
    for (const file of sourceFiles) {
      const lines = read(file).split("\n");
      lines.forEach((line, index) => {
        if (!sqlWord.test(line) && !/\bquery\s*\(/.test(line)) return;
        const joinedTemplate = /`[^`]*\$\{/.test(line);
        const concatenated = /["']\s*\+|\+\s*["']/.test(line);
        if (joinedTemplate || concatenated) offenders.push(`${rel(file)}:${index + 1}`);
      });
    }
    expect(offenders).toEqual([]);
  });

  it("T-COD-001: [community] the layers only import downwards", () => {
    const allowed: Record<string, string[]> = {
      domain: ["domain"],
      config: ["config", "domain"],
      repositories: ["repositories", "domain", "config"],
      services: ["services", "domain"],
      routes: ["routes", "services", "domain", "config"],
    };
    const violations: string[] = [];
    for (const file of sourceFiles) {
      const parts = rel(file).split("/");
      const layer = parts[1] ?? "";
      if (!(layer in allowed) || parts.length < 3) continue;
      for (const match of read(file).matchAll(/from\s+["'](\.[^"']+)["']/g)) {
        const target = path.posix.normalize(path.posix.join(path.posix.dirname(rel(file)), match[1] ?? ""));
        const targetLayer = target.split("/")[1] ?? "";
        if (target.split("/").length > 2 && targetLayer in allowed && !(allowed[layer] ?? []).includes(targetLayer)) {
          violations.push(`${rel(file)} imports ${target}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it("T-DAT-007: [community] every copy of the migration runner is identical", () => {
    const hashes = new Map<string, string>();
    for (const service of ["identity", "catalog", "community", "orders", "moderation"]) {
      const file = path.join(repoRoot, service, "src", "migrate.ts");
      if (fs.existsSync(file)) hashes.set(service, read(file));
    }
    expect(hashes.has("community")).toBe(true);
    expect(hashes.has("identity")).toBe(true);
    const [first, ...rest] = [...hashes.values()];
    for (const other of rest) expect(other).toBe(first);
  });

  it("T-SEC-020: [community] no source builds or injects HTML", () => {
    const pattern = /dangerouslySetInnerHTML|innerHTML|outerHTML|insertAdjacentHTML|document\.write|text\/html/;
    const hits = sourceFiles.filter((f) => pattern.test(read(f))).map(rel);
    expect(hits).toEqual([]);
  });

  it("T-OBS-006: [community] log lines carry exactly the fixed fields", () => {
    expect([...logFields]).toEqual(["time", "level", "requestId", "method", "route", "status", "durationMs", "caller", "code"]);
    const line = formatLogLine({
      time: "2026-12-20T00:00:00.000Z",
      level: "info",
      requestId: "3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e",
      method: "POST",
      route: "/v1/messages",
      status: 200,
      durationMs: 3,
      caller: "web",
      code: "none",
      body: { password: "secret" },
      stack: "Error: x\n at /srv/x.ts",
    } as never);
    expect(Object.keys(JSON.parse(line)).sort()).toEqual([...logFields].sort());
    expect(line).not.toMatch(/secret|stack|\/srv/);
    const minimal = JSON.parse(formatLogLine({ time: "t", level: "info", requestId: "r", method: "GET", route: "/health", status: 200, durationMs: 1 }));
    expect(Object.keys(minimal).sort()).toEqual(["durationMs", "level", "method", "requestId", "route", "status", "time"]);
  });
});

describe("feature file and test titles (D-14)", () => {
  it("D-14: [community] each scenario has one requirement tag and one T-ID tag", () => {
    const text = read(path.join(communityRoot, "features", "community.feature"));
    expect(checkFeatureTags(text)).toEqual({ ok: true, failures: [] });
    const tags = new Set(text.match(/@[A-Z]+-[A-Z0-9]+-\d+/g) ?? []);
    for (const id of requiredTests) expect(tags.has(`@${id}`), id).toBe(true);
    for (const id of requiredRequirements) expect(tags.has(`@${id}`), id).toBe(true);
  });

  it("D-14: [community] every required test ID appears in a test title", () => {
    const text = listFiles(path.join(communityRoot, "tests"))
      .filter((f) => f.endsWith(".ts"))
      .map(read)
      .join("\n");
    const missing = requiredTests.filter((id) => !new RegExp(`\\bit\\(\\s*[\`"']${id}:`).test(text));
    expect(missing).toEqual([]);
  });

  it("D-14: [community] every test title starts with an ID", () => {
    const titles: string[] = [];
    for (const file of listFiles(path.join(communityRoot, "tests")).filter((f) => f.endsWith(".test.ts"))) {
      for (const match of read(file).matchAll(/\bit\(\s*[`"']([^`"']+)[`"']/g)) titles.push(match[1] ?? "");
    }
    expect(titles.length).toBeGreaterThan(50);
    expect(checkTestTitles(titles).failures).toEqual([]);
  });
});
