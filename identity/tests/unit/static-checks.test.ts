import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { checkFeatureTags, checkTestTitles } from "../../../scripts/check-docs.mjs";
import { formatLogLine, logFields } from "../../src/domain/log.js";
import { repoRoot } from "../../../tests/helpers/repo-root.js";

const identityRoot = path.resolve(import.meta.dirname, "..", "..");

function listFiles(dir: string, found: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) listFiles(full, found);
    else found.push(full);
  }
  return found;
}

const sourceFiles = listFiles(path.join(identityRoot, "src")).filter((f) => f.endsWith(".ts"));
const read = (file: string): string => fs.readFileSync(file, "utf8");
const rel = (file: string): string => path.relative(identityRoot, file).split(path.sep).join("/");

describe("static checks on the identity source", () => {
  it("T-ZT-002: [identity] tokens are compared with timingSafeEqual and never with ===", () => {
    const text = read(path.join(identityRoot, "src", "routes", "service-auth.ts"));
    expect(text).toContain("timingSafeEqual");
    expect(text).not.toMatch(/token\s*[!=]==|[!=]==\s*token/i);
  });

  it("T-ZT-013: [identity] there is no bypass flag", () => {
    const pattern = /bypass|skip[_-]?auth|disable[_-]?auth|no[_-]?auth|insecure|allow[_-]?all|AUTH_OFF/i;
    const hits = sourceFiles.filter((f) => pattern.test(read(f))).map(rel);
    expect(hits).toEqual([]);
  });

  it("T-SEC-004: [identity] no SQL string is joined from variables", () => {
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

  it("T-COD-001: [identity] the layers only import downwards", () => {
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

  it("T-DAT-007: [identity] every copy of the migration runner is identical", () => {
    const hashes = new Map<string, string>();
    for (const service of ["identity", "catalog", "community", "orders", "moderation"]) {
      const file = path.join(repoRoot, service, "src", "migrate.ts");
      if (fs.existsSync(file)) hashes.set(service, read(file));
    }
    expect(hashes.has("identity")).toBe(true);
    const [first, ...rest] = [...hashes.values()];
    for (const other of rest) expect(other).toBe(first);
  });

  it("T-OBS-006: [identity] log lines carry exactly the fixed fields", () => {
    expect([...logFields]).toEqual(["time", "level", "requestId", "method", "route", "status", "durationMs", "caller", "code"]);
    const line = formatLogLine({
      time: "2026-12-20T00:00:00.000Z",
      level: "info",
      requestId: "3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e",
      method: "POST",
      route: "/v1/sign-in",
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
  it("D-14: [identity] each scenario has one requirement tag and one T-ID tag", () => {
    const text = read(path.join(identityRoot, "features", "identity.feature"));
    expect(checkFeatureTags(text)).toEqual({ ok: true, failures: [] });
    expect((text.match(/Scenario:/g) ?? []).length).toBe(23);
  });

  it("D-14: [identity] every test title starts with an ID", () => {
    const titles: string[] = [];
    for (const file of listFiles(path.join(identityRoot, "tests")).filter((f) => f.endsWith(".test.ts"))) {
      for (const match of read(file).matchAll(/\bit\(\s*[`"']([^`"']+)[`"']/g)) titles.push(match[1] ?? "");
    }
    expect(titles.length).toBeGreaterThan(40);
    expect(checkTestTitles(titles).failures).toEqual([]);
  });
});
