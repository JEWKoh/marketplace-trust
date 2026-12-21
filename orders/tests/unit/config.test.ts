import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { callers, catalogTokenVariable, ConfigError, identityTokenVariable, loadConfig, loadSeedSettings, moderationTokenVariable, ordersTokenVariables, trustTokenVariable } from "../../src/config/env.js";
import { clientIpOf } from "../../src/routes/client-ip.js";
import { readRepoFile, repoRoot } from "../../../tests/helpers/repo-root.js";
import { validEnv } from "../helpers/env.js";

function tokenRow(): { sends: string[]; receives: string[] } {
  const spec = readRepoFile("SPEC.md");
  const row = spec.split("\n").find((line) => line.startsWith("| orders | `TOKEN")) ?? "";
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
  it("T-ZT-004: [orders] the service holds only the tokens SPEC.md lists for it", () => {
    const row = tokenRow();
    expect(row.receives).toHaveLength(3);
    expect([...ordersTokenVariables].sort()).toEqual([...row.receives].sort());
    expect(callers).toEqual(["web", "community", "moderation"]);
    expect(row.sends).toContain(identityTokenVariable);
    expect(row.sends).toContain(catalogTokenVariable);
    expect(row.sends).toContain(trustTokenVariable);
    expect(row.sends).toContain(moderationTokenVariable);
    const used = new Set<string>();
    for (const file of listSource(path.join(repoRoot, "orders", "src"))) {
      for (const match of fs.readFileSync(file, "utf8").matchAll(/TOKEN_[A-Z]+_TO_[A-Z]+/g)) used.add(match[0]);
    }
    const allowed = new Set([...row.sends, ...row.receives]);
    expect([...used].filter((name) => !allowed.has(name))).toEqual([]);
    // Part 8 adds the trust and moderation tokens (D-60): the service reads all four tokens it sends.
    expect([...used].filter((name) => name.startsWith("TOKEN_ORDERS")).sort()).toEqual([...row.sends].sort());
    const config = loadConfig(validEnv());
    expect(Object.keys(config.tokens).sort()).toEqual([...callers].sort());
  });

  it("T-ZT-011: [orders] a missing variable is named and no value is in the message", () => {
    for (const name of [...ordersTokenVariables, identityTokenVariable, catalogTokenVariable, trustTokenVariable, moderationTokenVariable, "DATABASE_URL", "IDENTITY_URL", "CATALOG_URL", "TRUST_URL", "MODERATION_URL"]) {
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

  it("T-ZT-012: [orders] a token shorter than 32 characters or a repeated token is refused", () => {
    const env = validEnv();
    env["TOKEN_WEB_TO_ORDERS"] = "x".repeat(31);
    expect(() => loadConfig(env)).toThrow(/TOKEN_WEB_TO_ORDERS/);
    env["TOKEN_WEB_TO_ORDERS"] = "x".repeat(32);
    expect(() => loadConfig(env)).not.toThrow();
    env["TOKEN_MODERATION_TO_ORDERS"] = "x".repeat(32);
    expect(() => loadConfig(env)).toThrow(/TOKEN_MODERATION_TO_ORDERS/);
    const short = validEnv();
    short["TOKEN_ORDERS_TO_IDENTITY"] = "short";
    expect(() => loadConfig(short)).toThrow(/TOKEN_ORDERS_TO_IDENTITY/);
    const same = validEnv();
    same["TOKEN_ORDERS_TO_CATALOG"] = same["TOKEN_COMMUNITY_TO_ORDERS"];
    expect(() => loadConfig(same)).toThrow(/TOKEN_ORDERS_TO_CATALOG|TOKEN_COMMUNITY_TO_ORDERS/);
    const trustSame = validEnv();
    trustSame["TOKEN_ORDERS_TO_TRUST"] = trustSame["TOKEN_ORDERS_TO_MODERATION"];
    expect(() => loadConfig(trustSame)).toThrow(/TOKEN_ORDERS_TO_TRUST|TOKEN_ORDERS_TO_MODERATION/);
  });

  it("T-ZT-012: [orders] a bad service URL and a foreign host are refused", () => {
    expect(() => loadConfig({ ...validEnv(), IDENTITY_URL: "not a url" })).toThrow(/IDENTITY_URL/);
    expect(() => loadConfig({ ...validEnv(), CATALOG_URL: "not a url" })).toThrow(/CATALOG_URL/);
    expect(() => loadConfig({ ...validEnv(), TRUST_URL: "not a url" })).toThrow(/TRUST_URL/);
    expect(() => loadConfig({ ...validEnv(), MODERATION_URL: "not a url" })).toThrow(/MODERATION_URL/);
    expect(() => loadConfig({ ...validEnv(), HOST: "0.0.0.0" })).toThrow(/HOST/);
    expect(loadConfig({ ...validEnv(), HOST: undefined }).host).toBe("127.0.0.1");
    expect(loadConfig(validEnv()).port).toBe(4004);
  });

  it("T-ORD-021: [orders] the seed settings need the database, both service URLs and both tokens", () => {
    expect(() => loadSeedSettings({})).toThrow(/DATABASE_URL/);
    for (const name of ["IDENTITY_URL", "CATALOG_URL", "TOKEN_ORDERS_TO_IDENTITY", "TOKEN_ORDERS_TO_CATALOG"]) {
      expect(() => loadSeedSettings({ ...validEnv(), [name]: undefined }), name).toThrow(new RegExp(name));
    }
    const settings = loadSeedSettings(validEnv());
    expect(settings.identityUrl).toBe("http://127.0.0.1:4001");
    expect(settings.catalogUrl).toBe("http://127.0.0.1:4002");
  });
});

describe("client address (NF-SEC-04)", () => {
  it("T-SEC-008: [orders] X-Client-Ip counts only from web and only when it is an address", () => {
    expect(clientIpOf("web", "203.0.113.7", "127.0.0.1")).toBe("203.0.113.7");
    expect(clientIpOf("web", "2001:db8::1", "127.0.0.1")).toBe("2001:db8::1");
    expect(clientIpOf("community", "203.0.113.7", "127.0.0.1")).toBe("127.0.0.1");
    expect(clientIpOf("web", "not an address", "127.0.0.1")).toBe("127.0.0.1");
    expect(clientIpOf("web", undefined, "127.0.0.1")).toBe("127.0.0.1");
    expect(clientIpOf("web", undefined, undefined)).toBe("unknown");
  });
});
