import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { callers, catalogTokenVariables, ConfigError, identityTokenVariable, loadConfig, loadSeedSettings, moderationTokenVariable, trustTokenVariable } from "../../src/config/env.js";
import { clientIpOf } from "../../src/routes/client-ip.js";
import { readRepoFile, repoRoot } from "../../../tests/helpers/repo-root.js";
import { validEnv } from "../helpers/env.js";

function tokenRow(): { sends: string[]; receives: string[] } {
  const spec = readRepoFile("SPEC.md");
  const row = spec.split("\n").find((line) => line.startsWith("| catalog | `TOKEN")) ?? "";
  const cells = row.split("|").map((cell) => cell.trim());
  const names = (cell: string | undefined): string[] => [...(cell ?? "").matchAll(/`(TOKEN_[A-Z]+_TO_[A-Z]+)`/g)].map((m) => m[1] ?? "");
  return { sends: names(cells[2]), receives: names(cells[3]) };
}

function listSource(dir: string, found: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) listSource(full, found);
    else if (entry.name.endsWith(".ts")) found.push(full);
  }
  return found;
}

describe("tokens and configuration (NF-ZT-02, NF-ZT-06)", () => {
  it("T-ZT-004: [catalog] the service holds only the tokens SPEC.md lists for it", () => {
    const row = tokenRow();
    expect(row.receives).toHaveLength(4);
    expect([...catalogTokenVariables].sort()).toEqual([...row.receives].sort());
    expect(callers).toEqual(["web", "community", "orders", "moderation"]);
    expect(row.sends).toEqual(expect.arrayContaining([identityTokenVariable, trustTokenVariable, moderationTokenVariable]));
    const used = new Set<string>();
    for (const file of listSource(path.join(repoRoot, "catalog", "src"))) {
      for (const match of fs.readFileSync(file, "utf8").matchAll(/TOKEN_[A-Z]+_TO_[A-Z]+/g)) used.add(match[0]);
    }
    const allowed = new Set([...row.sends, ...row.receives]);
    expect([...used].filter((name) => !allowed.has(name))).toEqual([]);
    const config = loadConfig(validEnv());
    expect(Object.keys(config.tokens).sort()).toEqual([...callers].sort());
  });

  it("T-ZT-011: [catalog] a missing variable is named and no value is in the message", () => {
    for (const name of [...catalogTokenVariables, identityTokenVariable, trustTokenVariable, moderationTokenVariable, "DATABASE_URL", "IDENTITY_URL", "TRUST_URL", "MODERATION_URL"]) {
      const env = validEnv();
      delete env[name];
      let error: unknown;
      try {
        loadConfig(env);
      } catch (caught) {
        error = caught;
      }
      expect(error, name).toBeInstanceOf(ConfigError);
      expect((error as ConfigError).variable).toBe(name);
      for (const value of Object.values(env)) expect((error as Error).message).not.toContain(String(value));
    }
  });

  it("T-ZT-012: [catalog] a token shorter than 32 characters or a repeated token is refused", () => {
    const env = validEnv();
    env["TOKEN_WEB_TO_CATALOG"] = "x".repeat(31);
    expect(() => loadConfig(env)).toThrow(/TOKEN_WEB_TO_CATALOG/);
    env["TOKEN_WEB_TO_CATALOG"] = "x".repeat(32);
    expect(() => loadConfig(env)).not.toThrow();
    env["TOKEN_ORDERS_TO_CATALOG"] = "x".repeat(32);
    expect(() => loadConfig(env)).toThrow(/TOKEN_ORDERS_TO_CATALOG/);
    const short = validEnv();
    short["TOKEN_CATALOG_TO_IDENTITY"] = "short";
    expect(() => loadConfig(short)).toThrow(/TOKEN_CATALOG_TO_IDENTITY/);
    for (const name of [trustTokenVariable, moderationTokenVariable]) {
      expect(() => loadConfig({ ...validEnv(), [name]: "short" }), name).toThrow(new RegExp(name));
    }
    const same = validEnv();
    same[trustTokenVariable] = same[moderationTokenVariable];
    expect(() => loadConfig(same)).toThrow(/must differ/);
  });

  it("T-CAT-025: [catalog] the trust and moderation settings are read for the service and not for the seed", () => {
    const config = loadConfig(validEnv());
    expect(config.trustUrl).toBe("http://127.0.0.1:4006");
    expect(config.moderationUrl).toBe("http://127.0.0.1:4005");
    expect(() => loadConfig({ ...validEnv(), TRUST_URL: "not a url" })).toThrow(/TRUST_URL/);
    expect(() => loadConfig({ ...validEnv(), MODERATION_URL: "not a url" })).toThrow(/MODERATION_URL/);
    expect(() => loadSeedSettings({ DATABASE_URL: "postgresql://x", IDENTITY_URL: "http://127.0.0.1:4001", TOKEN_CATALOG_TO_IDENTITY: "i".repeat(40) })).not.toThrow();
  });

  it("T-ZT-012: [catalog] a bad identity URL and a foreign host are refused", () => {
    expect(() => loadConfig({ ...validEnv(), IDENTITY_URL: "not a url" })).toThrow(/IDENTITY_URL/);
    expect(() => loadConfig({ ...validEnv(), HOST: "0.0.0.0" })).toThrow(/HOST/);
    expect(loadConfig({ ...validEnv(), HOST: undefined }).host).toBe("127.0.0.1");
    expect(loadConfig(validEnv()).port).toBe(4002);
  });

  it("T-CAT-024: [catalog] the seed settings need the database, identity URL and identity token", () => {
    expect(() => loadSeedSettings({})).toThrow(/DATABASE_URL/);
    expect(() => loadSeedSettings({ ...validEnv(), TOKEN_CATALOG_TO_IDENTITY: undefined })).toThrow(/TOKEN_CATALOG_TO_IDENTITY/);
    expect(() => loadSeedSettings({ ...validEnv(), IDENTITY_URL: undefined })).toThrow(/IDENTITY_URL/);
    expect(loadSeedSettings(validEnv()).identityUrl).toBe("http://127.0.0.1:4001");
  });
});

describe("client address (NF-SEC-04)", () => {
  it("T-SEC-008: [catalog] X-Client-Ip counts only from web and only when it is an address", () => {
    expect(clientIpOf("web", "203.0.113.7", "127.0.0.1")).toBe("203.0.113.7");
    expect(clientIpOf("web", "2001:db8::1", "127.0.0.1")).toBe("2001:db8::1");
    expect(clientIpOf("orders", "203.0.113.7", "127.0.0.1")).toBe("127.0.0.1");
    expect(clientIpOf("web", "not an address", "127.0.0.1")).toBe("127.0.0.1");
    expect(clientIpOf("web", undefined, "127.0.0.1")).toBe("127.0.0.1");
    expect(clientIpOf("web", undefined, undefined)).toBe("unknown");
  });
});
